"""
Agent Orchestrator
==================

Single-pass RAG: parse query, retrieve scheme records, generate one grounded
answer. Intent classification is heuristic, not an extra LLM round-trip.
"""

from __future__ import annotations

import logging
import re
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.core.config import get_settings
from app.knowledge.catalog import rank_matching_schemes
from app.rag.hybrid_retriever import get_retriever
from app.rag.query_parser import fill_from_prompt, parse_query
from app.services.llm import get_llm_service

logger = logging.getLogger(__name__)
settings = get_settings()

PROFILE_KEYS = (
    "age",
    "income",
    "occupation",
    "state",
    "district",
    "language",
    "dialect",
    "full_name",
    "mobile",
    "has_land",
    "occupation_note",
    "notes",
    "gender",
    "is_bpl",
)

NEXT_QUESTION = {
    "en": {
        "name": "Please tell me your full name.",
        "mobile": "Please tell me your ten digit mobile number.",
        "age": "Please tell me how old you are.",
        "income": "Please tell me your yearly household income in rupees.",
        "occupation": "What work do you do? For example, you can say farmer, student, or shopkeeper.",
        "location": "Which district do you live in? Jaipur, Jodhpur, Udaipur, or any other place in Rajasthan is fine.",
    },
    "hi": {
        "name": "कृपया अपना पूरा नाम बताइए।",
        "mobile": "कृपया अपना दस अंकों का मोबाइल नंबर बताइए।",
        "age": "अब बताइए, आपकी उम्र कितने साल की है?",
        "income": "अब बताइए, आपके घर की सालाना आय कितने रुपये है?",
        "occupation": "आप क्या काम करते हैं? जैसे किसान, विद्यार्थी, या दुकानदार।",
        "location": "आप राजस्थान के किस जिले में रहते हैं? जयपुर, जोधपुर, उदयपुर, या कोई और जगह बताइए।",
    },
}

EXAMPLE_ANSWER = {
    "en": {
        "name": "My name is Sohan Soni",
        "mobile": "My mobile is 9876543210",
        "age": "I am 40 years old",
        "income": "My income is 150000",
        "occupation": "I am a farmer",
        "location": "I live in Jaipur",
    },
    "hi": {
        "name": "मेरा नाम सोहन सोनी है",
        "mobile": "मेरा मोबाइल 9876543210 है",
        "age": "मेरी उम्र 40 साल है",
        "income": "मेरी आय 150000 है",
        "occupation": "मैं किसान हूँ",
        "location": "मैं जयपुर में रहता हूँ",
    },
}

HANDOFF_LINE = {
    "en": (
        "Submit the application at an e-Mitra kiosk or on the official portal. "
        "This chat does not sign you in to e-Mitra or SSO."
    ),
    "hi": (
        "आवेदन ई-मित्र केंद्र या आधिकारिक पोर्टल पर जमा करें। "
        "यह चैट ई-मित्र या एसएसओ में साइन इन नहीं करता।"
    ),
}


def _first_sentence(text: str) -> str:
    cleaned = re.sub(r"https?://\S+", "", text or "")
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    parts = re.split(r"(?<=[।.!?])\s+", cleaned)
    for part in parts:
        if re.search(r"[\w\u0900-\u097F]", part):
            return part.strip()
    return cleaned


def _voice_prompt(
    language: str,
    stage: str,
    missing: Optional[str],
    response: str,
    hits: List[Dict[str, Any]],
) -> str:
    lang = _reply_language(language)
    if stage == "collect_profile" and missing:
        return NEXT_QUESTION[lang][missing]
    if stage in {"application_checklist", "handoff"}:
        return _first_sentence(response)
    if hits:
        meta = hits[0].get("metadata") or {}
        scheme = hits[0].get("scheme") or {}
        name = str(
            (scheme.get("name_hindi") if lang == "hi" else None)
            or meta.get("scheme_name")
            or scheme.get("name")
            or ""
        ).strip()
        if lang == "hi":
            if name:
                return f"मैंने {name} सहित कुछ योजनाएँ स्क्रीन पर लिखी हैं। किसी एक का नाम बोलिए।"
            return "मैंने कुछ योजनाएँ स्क्रीन पर लिखी हैं। किसी एक का नाम बोलिए।"
        if name:
            return f"I have listed schemes including {name}. Say a name if you want details."
        return "I have listed a few schemes on the screen. Say a name if you want details."
    return _first_sentence(response)


def _spoken_ack(lang: str, profile: Dict[str, Any]) -> str:
    name = str(profile.get("full_name") or "").strip()
    age = profile.get("age")
    has_mobile = bool(str(profile.get("mobile") or "").strip())
    if lang == "hi":
        parts: List[str] = []
        if name and has_mobile:
            parts.append(f"जी {name} जी, आपका नाम और मोबाइल नंबर मिल गया है।")
        elif name:
            parts.append(f"जी {name} जी, आपका नाम मिल गया है।")
        elif has_mobile:
            parts.append("जी, आपका मोबाइल नंबर मिल गया है।")
        if age not in (None, ""):
            parts.append(f"आपकी उम्र {age} साल है।")
        return " ".join(parts)
    parts = []
    if name and has_mobile:
        parts.append(f"Thank you, {name}. I have your name and mobile number.")
    elif name:
        parts.append(f"Thank you, {name}. I have your name.")
    elif has_mobile:
        parts.append("Thank you. I have your mobile number.")
    if age not in (None, ""):
        parts.append(f"You are {age} years old.")
    return " ".join(parts)


def next_missing(profile: Dict[str, Any]) -> Optional[str]:
    if not str(profile.get("full_name") or "").strip():
        return "name"
    if not str(profile.get("mobile") or "").strip():
        return "mobile"
    if profile.get("age") in (None, ""):
        return "age"
    if profile.get("income") in (None, ""):
        return "income"
    if not profile.get("occupation"):
        return "occupation"
    if not (profile.get("state") or profile.get("district")):
        return "location"
    return None


def guide_stage_for(profile: Dict[str, Any], intent: str) -> str:
    if next_missing(profile):
        return "collect_profile"
    if intent == "application_help":
        return "handoff"
    if intent == "document_query":
        return "application_checklist"
    return "match_schemes"


def _reply_language(language: str) -> str:
    return "hi" if language == "hi" else "en"


LANGUAGE_NAMES = {
    "en": "English",
    "hi": "Hindi",
    "te": "Telugu",
    "ta": "Tamil",
    "bn": "Bengali",
    "mr": "Marathi",
    "gu": "Gujarati",
    "kn": "Kannada",
    "ml": "Malayalam",
    "pa": "Punjabi",
    "or": "Odia",
}


class ConversationMemory:
    def __init__(self, max_turns: int = 10):
        self.max_turns = max_turns
        self._sessions: Dict[str, Dict] = defaultdict(
            lambda: {
                "messages": [],
                "user_profile": {},
                "guide_stage": "discover",
                "last_asked": None,
                "language": "en",
                "created_at": datetime.now(timezone.utc).isoformat(),
                "last_activity": datetime.now(timezone.utc).isoformat(),
            }
        )

    def add_message(self, session_id: str, role: str, content: str, metadata: dict = None):
        session = self._sessions[session_id]
        session["messages"].append(
            {
                "role": role,
                "content": content,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "metadata": metadata or {},
            }
        )
        session["last_activity"] = datetime.now(timezone.utc).isoformat()
        if len(session["messages"]) > self.max_turns * 2:
            session["messages"] = session["messages"][-self.max_turns * 2 :]

    def get_history(self, session_id: str) -> Optional[Dict]:
        return self._sessions.get(session_id)

    def get_context_messages(self, session_id: str, last_n: int = 6) -> List[Dict]:
        session = self._sessions.get(session_id, {})
        return session.get("messages", [])[-last_n:]

    def update_user_profile(self, session_id: str, profile: dict):
        self._sessions[session_id]["user_profile"].update(profile)

    def set_guide_stage(self, session_id: str, stage: str):
        self._sessions[session_id]["guide_stage"] = stage

    def set_last_asked(self, session_id: str, field: Optional[str]):
        self._sessions[session_id]["last_asked"] = field

    def set_language(self, session_id: str, language: str):
        self._sessions[session_id]["language"] = language


class AgentOrchestrator:
    def __init__(self):
        self.memory = ConversationMemory()
        self.retriever = get_retriever()
        self.llm = get_llm_service()
        logger.info("AgentOrchestrator ready (catalog RAG, single LLM pass)")

    def _format_scheme_record(self, doc: Dict[str, Any], index: int) -> str:
        meta = doc.get("metadata") or {}
        scheme = doc.get("scheme") or {}
        docs = scheme.get("documents_required") or []
        doc_line = ", ".join(item.get("name") for item in docs if item.get("name")) or "See official portal"
        return (
            f"[SCHEME {index}] {meta.get('scheme_name') or scheme.get('name')}\n"
            f"Official name: {scheme.get('full_name') or meta.get('full_name') or ''}\n"
            f"Category: {meta.get('category')}\n"
            f"Ministry: {scheme.get('ministry') or meta.get('ministry') or ''}\n"
            f"Benefit: {scheme.get('benefits') or meta.get('benefit_summary')}\n"
            f"Eligibility: {scheme.get('eligibility_summary') or meta.get('eligibility_summary')}\n"
            f"Documents: {doc_line}\n"
            f"How to apply: {scheme.get('application_process') or ''}\n"
            f"Official URL: {scheme.get('apply_url') or meta.get('apply_url') or ''}\n"
            f"Helpline: {scheme.get('helpline') or 'Not listed'}"
        )

    def _template_response(self, query: str, hits: List[Dict[str, Any]], intent: str) -> str:
        if intent == "greeting":
            return (
                "Namaste. I can help you find central government schemes, check likely "
                "eligibility, and point you to the official application page. Tell me your "
                "work, state, or the scheme name."
            )
        if not hits:
            return (
                "I do not have a matching scheme in the current catalog for that question. "
                "Try a scheme name such as PM-KISAN or Ayushman Bharat, or describe your "
                "occupation and need. You can also search the official catalogue at "
                "https://www.myscheme.gov.in/"
            )

        lines = [
            "Here are the closest official scheme records for your question. Confirm final "
            "eligibility on the ministry portal before you apply."
        ]
        for doc in hits[:3]:
            meta = doc.get("metadata") or {}
            scheme = doc.get("scheme") or {}
            name = meta.get("scheme_name") or scheme.get("name")
            lines.append("")
            lines.append(f"{name}")
            lines.append(f"Benefit: {scheme.get('benefits') or meta.get('benefit_summary')}")
            lines.append(
                f"Who it is for: {scheme.get('eligibility_summary') or meta.get('eligibility_summary')}"
            )
            apply_url = scheme.get("apply_url") or meta.get("apply_url")
            if apply_url:
                lines.append(f"Apply or read more: {apply_url}")
        return "\n".join(lines)

    def _system_prompt(self, language: str) -> str:
        language_name = LANGUAGE_NAMES.get(language, "English")
        return f"""You are RAJSAARTHI AI, a public-scheme guide for Indian citizens.
You speak like a calm, polite woman helping someone at a public counter.

Rules:
- Use ONLY the scheme records in the user message. Do not invent amounts, dates, deadlines, or eligibility rules.
- If a detail is missing from the records, say so and point to the official URL.
- Prefer short, practical answers. Lead with the direct answer, then 1-3 matching schemes.
- For each scheme include benefit, who it is for, one next step, and the official URL if present.
- Do not start with a greeting unless the user greeted you.
- Never claim you have submitted an application or checked a live government database.
- Respond in {language_name}. Keep official scheme names in their common English form.
- Write complete spoken sentences. Do not use labels, colons, or comma-separated fact lists.
- In Hindi, write natural Devanagari. Do not mix English except scheme names.
- Do not use em dashes. Use commas, periods, or a hyphen.
"""

    async def generate_response(
        self,
        query: str,
        context: List[str],
        session_id: str,
        intent_info: Dict,
        user_profile: Optional[Dict] = None,
        hits: Optional[List[Dict[str, Any]]] = None,
    ) -> str:
        language = "en"
        session = self.memory.get_history(session_id)
        if session:
            language = session.get("language", "en")

        if not settings.groq_api_key:
            return self._template_response(query, hits or [], intent_info.get("intent", "general_query"))

        history = self.memory.get_context_messages(session_id)
        history_text = ""
        if history:
            history_text = "Recent conversation:\n" + "\n".join(
                f"{'User' if m['role'] == 'user' else 'RAJSAARTHI AI'}: {m['content']}"
                for m in history[-4:]
            )

        profile_text = ""
        if user_profile:
            parts = [
                f"{key}: {value}"
                for key, value in user_profile.items()
                if value not in (None, "")
            ]
            if parts:
                profile_text = "User profile: " + ", ".join(parts)

        prompt = f"""{history_text}

{profile_text}

SCHEME RECORDS:
{chr(10).join(context) if context else "No matching scheme records."}

USER INTENT: {intent_info.get("intent")}
USER QUESTION: {query}

Write the answer now."""
        try:
            response = self.llm.complete(
                prompt,
                system_prompt=self._system_prompt(language),
                temperature=0.2,
                max_tokens=700,
            )
            return self._clean_response_intro(
                self._sanitize_copy(response),
                intent_info.get("intent", "general_query"),
                history,
            )
        except Exception as exc:
            logger.error("LLM generation failed, using template: %s", exc)
            return self._template_response(query, hits or [], intent_info.get("intent", "general_query"))

    def _sanitize_copy(self, text: str) -> str:
        cleaned = text or ""
        for old, new in (("\u2014", "-"), ("\u2013", "-"), ("\u2011", "-"), ("\u00a0", " ")):
            cleaned = cleaned.replace(old, new)
        return cleaned

    def _clean_response_intro(self, response: str, intent: str, history: List[Dict]) -> str:
        if intent == "greeting":
            return (response or "").strip()
        assistant_turns = [m for m in history if m.get("role") == "assistant"]
        if not assistant_turns:
            return (response or "").strip()
        cleaned = (response or "").strip()
        cleaned = re.sub(
            r"^(namaste|hello|hi|hey)\s*[!.:\-]*\s*",
            "",
            cleaned,
            flags=re.IGNORECASE,
        )
        return cleaned.strip() or (response or "").strip()

    async def classify_intent(self, query: str) -> Dict[str, Any]:
        return parse_query(query)

    async def process(
        self,
        query: str,
        language: str = "en",
        session_id: Optional[str] = None,
        user_profile: Optional[Dict] = None,
    ) -> Dict[str, Any]:
        if not session_id:
            session_id = f"session_{datetime.now(timezone.utc).timestamp()}"

        try:
            session = self.memory.get_history(session_id) or {}
            stored = session.get("user_profile") or {}
            last_asked = session.get("last_asked")
            incoming = {
                key: value
                for key, value in (user_profile or {}).items()
                if value not in (None, "")
            }
            merged_profile = {**stored, **incoming}
            for key in ("age", "income"):
                value = merged_profile.get(key)
                if isinstance(value, str) and str(value).isdigit():
                    merged_profile[key] = int(value)
            merged_profile["language"] = language

            search_query = query
            if language != "en":
                try:
                    from app.agents.language_agent import get_language_agent

                    search_query = get_language_agent().translate_to_english(query, language)
                except Exception as exc:
                    logger.warning("Query translation skipped: %s", exc)
                    search_query = query

            fact_keys = (
                "age",
                "income",
                "occupation",
                "state",
                "district",
                "full_name",
                "mobile",
                "has_land",
                "occupation_note",
            )

            def absorb(source: Optional[Dict[str, Any]]) -> None:
                if not source:
                    return
                for key in fact_keys:
                    value = source.get(key)
                    if value not in (None, ""):
                        merged_profile[key] = value

            for message in session.get("messages") or []:
                if message.get("role") == "user":
                    absorb(fill_from_prompt(message.get("content") or "", None))
            absorb(fill_from_prompt(query, last_asked))
            if search_query != query:
                absorb(fill_from_prompt(search_query, last_asked))

            notes = [merged_profile.get("notes") or "", query.strip()]
            merged_profile["notes"] = " | ".join(part for part in notes if part)[-800:]

            intent_info = parse_query(search_query, merged_profile)
            if query != search_query:
                original = parse_query(query, merged_profile)
                absorb(original)
                if original.get("intent") and original.get("intent") != "greeting":
                    intent_info["intent"] = original["intent"]
                    intent_info["scheme_ids"] = original.get("scheme_ids") or intent_info.get("scheme_ids")
            absorb(intent_info)

            missing = next_missing(merged_profile)
            stage = guide_stage_for(merged_profile, intent_info.get("intent") or "")
            self.memory.update_user_profile(session_id, merged_profile)
            self.memory.set_guide_stage(session_id, stage)
            self.memory.set_last_asked(session_id, missing)
            try:
                from app.db.users import upsert_citizen_profile

                upsert_citizen_profile(merged_profile)
            except Exception as exc:
                logger.warning("Citizen profile save skipped: %s", exc)
            self.memory.add_message(session_id, "user", query)
            self.memory.set_language(session_id, language)
            hits: List[Dict[str, Any]] = []
            if stage == "collect_profile" and intent_info.get("scheme_ids"):
                hits = self.retriever.search(
                    search_query, top_k=3, user_profile=merged_profile
                )
            elif stage != "collect_profile":
                named = (
                    self._named_hits(intent_info.get("scheme_ids") or [])
                    if stage in {"application_checklist", "handoff"}
                    else []
                )
                hits = named or self._ranked_hits(merged_profile) or self.retriever.search(
                    search_query, top_k=4, user_profile=merged_profile
                )

            if stage == "collect_profile":
                response = self._collect_reply(language, missing or "age", merged_profile, hits, intent_info)
                suggestions = [EXAMPLE_ANSWER[_reply_language(language)][missing or "age"]]
            elif stage in {"application_checklist", "handoff"}:
                response = self._checklist_reply(language, hits, stage)
                suggestions = self._generate_suggestions(
                    intent_info,
                    [self._scheme_card(doc) for doc in hits[:1]],
                    language,
                )
            else:
                context_texts = [
                    self._format_scheme_record(doc, index + 1) for index, doc in enumerate(hits)
                ]
                response = await self.generate_response(
                    query=query,
                    context=context_texts,
                    session_id=session_id,
                    intent_info=intent_info,
                    user_profile=merged_profile,
                    hits=hits,
                )
                suggestions = self._generate_suggestions(
                    intent_info,
                    [self._scheme_card(doc) for doc in hits[:1]],
                    language,
                )

            spoken = _voice_prompt(language, stage, missing, response, hits)

            self.memory.add_message(
                session_id,
                "assistant",
                response,
                {
                    "intent": intent_info.get("intent"),
                    "confidence": intent_info.get("confidence"),
                },
            )

            schemes = []
            seen = set()
            for doc in hits[:6]:
                meta = doc.get("metadata") or {}
                scheme_id = meta.get("scheme_id") or doc.get("id")
                if not scheme_id or scheme_id in seen:
                    continue
                seen.add(scheme_id)
                schemes.append(self._scheme_card(doc))

            return {
                "response": response,
                "intent": intent_info.get("intent"),
                "confidence": intent_info.get("confidence"),
                "schemes": schemes,
                "suggested_questions": suggestions,
                "session_id": session_id,
                "retrieval_count": len(hits),
                "user_profile": merged_profile,
                "guide_stage": stage,
                "spoken_text": spoken,
            }
        except Exception as exc:
            logger.error("Query processing error: %s", exc, exc_info=True)
            return {
                "response": "I could not complete that request. Please try again with a scheme name or a short description of your work and need.",
                "intent": "error",
                "confidence": 0,
                "schemes": [],
                "suggested_questions": [
                    "Tell me about PM-KISAN",
                    "What health cover can my family get?",
                    "I am a farmer in Maharashtra. What can I apply for?",
                ],
                "session_id": session_id,
            }

    def _scheme_card(self, doc: Dict[str, Any]) -> Dict[str, Any]:
        from app.knowledge.catalog import get_scheme

        meta = doc.get("metadata") or {}
        scheme_id = meta.get("scheme_id") or doc.get("id") or ""
        record = doc.get("scheme") or get_scheme(str(scheme_id)) or {}
        return {
            "id": str(scheme_id),
            "name": meta.get("scheme_name") or record.get("name") or "",
            "category": meta.get("category") or record.get("category") or "",
            "benefit_summary": meta.get("benefit_summary") or record.get("benefit_amount") or record.get("benefits") or "",
            "eligibility_summary": meta.get("eligibility_summary") or record.get("eligibility_summary") or "",
            "apply_url": meta.get("apply_url") or record.get("apply_url"),
            "documents_required": record.get("documents_required") or [],
            "application_process": record.get("application_process") or "",
            "match_score": doc.get("match_score"),
        }

    def _named_hits(self, scheme_ids: List[str]) -> List[Dict[str, Any]]:
        from app.knowledge.catalog import get_scheme

        hits: List[Dict[str, Any]] = []
        for scheme_id in scheme_ids:
            scheme = get_scheme(scheme_id)
            if not scheme:
                continue
            hits.append(
                {
                    "id": scheme["id"],
                    "scheme": scheme,
                    "match_score": 1.0,
                    "metadata": {
                        "scheme_id": scheme["id"],
                        "scheme_name": scheme.get("name") or "",
                        "category": scheme.get("category") or "",
                        "benefit_summary": scheme.get("benefit_amount") or scheme.get("benefits") or "",
                        "eligibility_summary": scheme.get("eligibility_summary") or "",
                        "apply_url": scheme.get("apply_url"),
                    },
                }
            )
        return hits

    def _ranked_hits(self, profile: Dict[str, Any]) -> List[Dict[str, Any]]:
        ranked: List[Dict[str, Any]] = []
        for item in rank_matching_schemes(profile, limit=6):
            scheme = item["scheme"]
            ranked.append(
                {
                    "id": scheme["id"],
                    "scheme": scheme,
                    "match_score": item["match_score"],
                    "metadata": {
                        "scheme_id": scheme["id"],
                        "scheme_name": scheme.get("name") or "",
                        "category": scheme.get("category") or "",
                        "benefit_summary": scheme.get("benefit_amount") or scheme.get("benefits") or "",
                        "eligibility_summary": scheme.get("eligibility_summary") or "",
                        "apply_url": scheme.get("apply_url"),
                    },
                }
            )
        return ranked

    def _collect_reply(
        self,
        language: str,
        missing: str,
        profile: Dict[str, Any],
        hits: List[Dict[str, Any]],
        intent_info: Dict[str, Any],
    ) -> str:
        lang = _reply_language(language)
        question = NEXT_QUESTION[lang][missing]
        ack = _spoken_ack(lang, profile)
        if hits:
            body = self._template_response("", hits, intent_info.get("intent") or "")
            return f"{body}\n\n{question}"
        if ack:
            return f"{ack} {question}"
        return question

    def _checklist_reply(self, language: str, hits: List[Dict[str, Any]], stage: str) -> str:
        lang = _reply_language(language)
        card = self._scheme_card(hits[0]) if hits else {}
        name = card.get("name") or "this scheme"
        docs = card.get("documents_required") or []
        names = [item.get("name") for item in docs if item.get("name")]
        doc_line = ", ".join(names) if names else ""
        if lang == "hi":
            lines = [f"{name} के लिए कागज़ साथ रखें।"]
            if doc_line:
                lines.append(doc_line + "।")
            if card.get("application_process"):
                lines.append(card["application_process"])
        else:
            lines = [f"Carry these papers for {name}."]
            if doc_line:
                lines.append(doc_line + ".")
            if card.get("application_process"):
                lines.append(card["application_process"])
        if card.get("apply_url"):
            lines.append(card["apply_url"])
        if stage == "handoff":
            lines.append(HANDOFF_LINE[lang])
            url = (settings.emitra_handoff_url or "").strip()
            if url:
                lines.append(url)
        return "\n".join(lines)

    def _generate_suggestions(
        self, intent_info: Dict, schemes: List[Dict], language: str = "en"
    ) -> List[str]:
        if schemes:
            name = schemes[0].get("name") or "this scheme"
            if _reply_language(language) == "hi":
                return [
                    f"{name} के लिए कौन से कागज़ चाहिए?",
                    f"{name} के लिए आवेदन कैसे करें?",
                    "और कौन सी योजना मिल सकती है?",
                ]
            return [
                f"What documents are needed for {name}?",
                f"How do I apply for {name}?",
                "What else might I be eligible for?",
            ]
        intent = intent_info.get("intent")
        mapping = {
            "greeting": [
                "I am a farmer. Which schemes fit me?",
                "Tell me about Ayushman Bharat",
                "How does PM-KISAN pay the Rs. 6,000?",
            ],
            "eligibility_check": [
                "I need housing support in a village",
                "What scholarships can a student apply for?",
                "Are there loans for a small shop?",
            ],
        }
        return mapping.get(
            intent,
            [
                "What schemes am I eligible for?",
                "Tell me about PM-KISAN",
                "How do I apply for Ayushman Bharat?",
            ],
        )

    def get_conversation_history(self, session_id: str) -> Optional[Dict]:
        return self.memory.get_history(session_id)


_orchestrator: Optional[AgentOrchestrator] = None


def get_orchestrator() -> AgentOrchestrator:
    global _orchestrator
    if _orchestrator is None:
        _orchestrator = AgentOrchestrator()
    return _orchestrator

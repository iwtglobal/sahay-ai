"""Fast heuristic query understanding. No LLM round-trip."""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

from app.core.config import INDIAN_STATES, SCHEME_CATEGORIES
from app.knowledge.catalog import load_catalog

OCCUPATION_ALIASES = {
    "farmer": [
        "farmer",
        "kisan",
        "krishi",
        "agriculture",
        "cultivator",
        "farming",
        "rythu",
        "kisaan",
        "किसान",
        "खेती",
        "खेत",
        "जमीन",
        "भूमि",
        "farm",
        "land",
    ],
    "student": ["student", "school", "college", "scholarship", "class", "exam", "छात्र", "विद्यार्थी"],
    "self-employed": [
        "self employed",
        "self-employed",
        "shopkeeper",
        "vendor",
        "business",
        "kirana",
        "thela",
        "artisan",
        "msme",
        "startup",
        "दुकानदार",
        "व्यापारी",
        "दुकान",
        "व्यापार",
        "कामधंधा",
    ],
    "unemployed": [
        "unemployed",
        "jobless",
        "no job",
        "looking for work",
        "rozgar",
        "बेरोजगार",
        "मजदूर",
        "labour",
        "labor",
        "dihari",
        "दिहाड़ी",
    ],
    "employee": [
        "salaried",
        "private job",
        "government employee",
        "job holder",
        "नौकरी",
        "नौकर",
        "teacher",
        "शिक्षक",
        "driver",
        "ड्राइवर",
    ],
}

HI_DISTRICTS = {
    "जयपुर": "Jaipur",
    "जोधपुर": "Jodhpur",
    "उदयपुर": "Udaipur",
    "कोटा": "Kota",
    "बीकानेर": "Bikaner",
    "अजमेर": "Ajmer",
    "भीलवाड़ा": "Bhilwara",
    "अलवर": "Alwar",
    "सीकर": "Sikar",
    "भरतपुर": "Bharatpur",
    "पाली": "Pali",
    "नागौर": "Nagaur",
    "झुंझुनू": "Jhunjhunu",
    "बाड़मेर": "Barmer",
    "जैसलमेर": "Jaisalmer",
    "बांसवाड़ा": "Banswara",
    "डूंगरपुर": "Dungarpur",
    "सिरोही": "Sirohi",
    "टोंक": "Tonk",
    "बूंदी": "Bundi",
    "बारां": "Baran",
    "झालावाड़": "Jhalawar",
    "करौली": "Karauli",
    "धौलपुर": "Dholpur",
    "राजसमंद": "Rajsamand",
    "प्रतापगढ़": "Pratapgarh",
    "हनुमानगढ़": "Hanumangarh",
    "श्रीगंगानगर": "Sri Ganganagar",
    "गंगानगर": "Sri Ganganagar",
    "दौसा": "Dausa",
    "चित्तौड़गढ़": "Chittorgarh",
}

RAJASTHAN_DISTRICTS = (
    "jaipur",
    "jodhpur",
    "udaipur",
    "kota",
    "bikaner",
    "ajmer",
    "bhilwara",
    "alwar",
    "sikar",
    "bharatpur",
    "pali",
    "nagaur",
    "churu",
    "jhunjhunu",
    "barmer",
    "jaisalmer",
    "banswara",
    "dungarpur",
    "sirohi",
    "tonk",
    "bundi",
    "baran",
    "jhalawar",
    "karauli",
    "dholpur",
    "rajsamand",
    "pratapgarh",
    "hanumangarh",
    "ganganagar",
    "dausa",
    "chittorgarh",
)

STATE_ALIASES = {
    "राजस्थान": "Rajasthan",
    "rajasthan": "Rajasthan",
}

INTENT_PATTERNS = {
    "greeting": [
        r"\b(hi|hello|hey|namaste|namaskar|good morning|good evening)\b",
        r"^(hi|hello|hey)[\s!.]*$",
    ],
    "eligibility_check": [
        r"\b(eligib|am i|do i qualify|can i get|can i apply|paatr|patra)\b",
        r"\bfor me\b",
        r"\bmy (age|income|state|occupation)\b",
    ],
    "document_query": [r"\b(document|papers|aadhaar|ration card|proof)\b"],
    "application_help": [
        r"\bhow (?:do i |to )?apply\b",
        r"\b(apply online|application|register)\b",
        r"आवेदन",
    ],
    "benefit_query": [r"\b(benefit|amount|how much|rs\.|rupee|instalment|money)\b"],
    "status_check": [r"\b(status|track|instalment credited|payment received)\b"],
    "comparison": [r"\b(compare|difference between|vs\.?|versus)\b"],
}


def _normalize(text: str) -> str:
    cleaned = (text or "").lower()
    cleaned = re.sub(r"[-_/]", " ", cleaned)
    cleaned = re.sub(r"[^a-z0-9\u0900-\u097f\s]", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned.strip()


def _alias_index() -> Dict[str, str]:
    index: Dict[str, str] = {}
    for scheme in load_catalog():
        names = [
            scheme["id"],
            scheme["name"],
            scheme.get("full_name", ""),
            *(scheme.get("aliases") or []),
        ]
        for name in names:
            key = _normalize(name)
            if len(key) >= 3:
                index[key] = scheme["id"]
    return index


def _digits(text: str) -> str:
    return re.sub(r"(?<=\d)[, ](?=\d)", "", text or "")


HI_SMALL = {
    "शून्य": 0,
    "एक": 1,
    "दो": 2,
    "तीन": 3,
    "चार": 4,
    "पांच": 5,
    "पाँच": 5,
    "छह": 6,
    "छः": 6,
    "सात": 7,
    "आठ": 8,
    "नौ": 9,
    "दस": 10,
    "ग्यारह": 11,
    "बारह": 12,
    "तेरह": 13,
    "चौदह": 14,
    "पंद्रह": 15,
    "सोलह": 16,
    "सत्रह": 17,
    "अठारह": 18,
    "उन्नीस": 19,
    "बीस": 20,
    "इक्कीस": 21,
    "बाईस": 22,
    "तेईस": 23,
    "चौबीस": 24,
    "पच्चीस": 25,
    "छब्बीस": 26,
    "सत्ताईस": 27,
    "अट्ठाईस": 28,
    "उनतीस": 29,
    "तीस": 30,
    "इकतीस": 31,
    "बत्तीस": 32,
    "तैंतीस": 33,
    "चौंतीस": 34,
    "पैंतीस": 35,
    "पैतीस": 35,
    "छत्तीस": 36,
    "सैंतीस": 37,
    "अड़तीस": 38,
    "उनतालीस": 39,
    "चालीस": 40,
    "इकतालीस": 41,
    "बयालीस": 42,
    "तैंतालीस": 43,
    "चौवालीस": 44,
    "पैंतालीस": 45,
    "पैंतालिस": 45,
    "छियालीस": 46,
    "सैंतालीस": 47,
    "अड़तालीस": 48,
    "उनचास": 49,
    "पचास": 50,
    "इक्यावन": 51,
    "बावन": 52,
    "तिरपन": 53,
    "चौवन": 54,
    "पचपन": 55,
    "छप्पन": 56,
    "सत्तावन": 57,
    "अट्ठावन": 58,
    "उनसठ": 59,
    "साठ": 60,
    "इकसठ": 61,
    "बासठ": 62,
    "तिरसठ": 63,
    "चौंसठ": 64,
    "पैंसठ": 65,
    "छियासठ": 66,
    "सड़सठ": 67,
    "अड़सठ": 68,
    "उनहत्तर": 69,
    "सत्तर": 70,
    "इकहत्तर": 71,
    "बहत्तर": 72,
    "तिहत्तर": 73,
    "चौहत्तर": 74,
    "पचहत्तर": 75,
    "छिहत्तर": 76,
    "सतहत्तर": 77,
    "अठहत्तर": 78,
    "उनासी": 79,
    "अस्सी": 80,
    "इक्यासी": 81,
    "बयासी": 82,
    "तिरासी": 83,
    "चौरासी": 84,
    "पचासी": 85,
    "छियासी": 86,
    "सत्तासी": 87,
    "अठासी": 88,
    "नवासी": 89,
    "नब्बे": 90,
    "इक्यानवे": 91,
    "बानवे": 92,
    "तिरानवे": 93,
    "चौरानवे": 94,
    "पंचानवे": 95,
    "छियानवे": 96,
    "सत्तानवे": 97,
    "अट्ठानवे": 98,
    "निन्यानवे": 99,
    "सौ": 100,
}


def _replace_hi_numbers(text: str) -> str:
    out = text or ""
    for word, value in sorted(HI_SMALL.items(), key=lambda item: len(item[0]), reverse=True):
        out = re.sub(
            rf"(?<![\u0900-\u097f]){re.escape(word)}(?![\u0900-\u097f])",
            str(value),
            out,
        )
    return out


def _income_from_text(text: str) -> Optional[int]:
    both = re.search(
        r"(\d+(?:\.\d+)?)\s*(?:lakh|lac|लाख)\s+(\d+(?:\.\d+)?)\s*(?:thousand|hazar|हजार)",
        text,
    )
    if both:
        return int(float(both.group(1)) * 100000 + float(both.group(2)) * 1000)
    lakh = re.search(r"(\d+(?:\.\d+)?)\s*(?:lakh|lac|लाख)\b", text)
    thousand = re.search(r"(\d+(?:\.\d+)?)\s*(?:thousand|hazar|हजार)\b", text)
    if lakh:
        return int(float(lakh.group(1)) * 100000)
    if thousand:
        return int(float(thousand.group(1)) * 1000)
    number = re.search(r"\b(\d{3,8})\b", text)
    if number:
        return int(number.group(1))
    return None


_MOBILE_LABEL = re.compile(
    r"(?:mobile|phone|whatsapp|मोबाइल|मोबाइल नंबर|फोन|नंबर|नम्बर)\s*(?:is|hai|है|:)?\s*(?:\+?91[\s-]*)?([6-9]\d{9})\b",
    re.IGNORECASE,
)
_NAME_STOP = {
    "hello",
    "hi",
    "hey",
    "namaste",
    "नमस्ते",
    "farmer",
    "किसान",
    "yes",
    "no",
    "haan",
    "हां",
}


def extract_mobile(text: str) -> Optional[str]:
    raw = text or ""
    labeled = _MOBILE_LABEL.search(raw)
    if labeled:
        return labeled.group(1)
    compact = re.sub(r"\D", "", raw)
    if compact.startswith("91") and len(compact) == 12:
        compact = compact[2:]
    if re.fullmatch(r"[6-9]\d{9}", compact) and len(re.sub(r"\D", "", raw)) in {10, 12}:
        return compact
    return None


def extract_citizen_facts(query: str) -> Dict[str, Any]:
    """Pull name, mobile, age, income, occupation, and place out of one utterance."""
    raw = _replace_hi_numbers(_digits(query or ""))
    normalized = _normalize(raw)
    facts: Dict[str, Any] = {}

    name_match = re.search(
        r"(?:मेरा नाम|मेरी नाम|my name is)\s+([a-zA-Z\u0900-\u097f][a-zA-Z\u0900-\u097f. ]{1,40}?)(?=\s*(?:,|and|aur|और|है|हूँ|हूं|mobile|मोबाइल|मेरी|मेरा)|$)",
        raw,
        flags=re.IGNORECASE,
    )
    if name_match:
        name = re.sub(r"\s+", " ", name_match.group(1)).strip(" .")
        if name and not re.fullmatch(r"\d+", name):
            facts["full_name"] = name.title() if name.isascii() else name

    mobile = extract_mobile(raw)
    if mobile:
        facts["mobile"] = mobile

    age_match = re.search(
        r"(?:\bage\b|\baged\b|\bumar\b|\bumra\b|उम्र|आयु|\byears?\s+old\b)\s*(?:is|of|hai|है)?\s*(\d{1,3})\b",
        normalized,
    )
    if not age_match:
        age_match = re.search(
            r"\b(\d{1,3})\s*(?:years?|yrs|saal|varsh|वर्ष|साल)(?:\s*(?:old|का|की|के))?",
            normalized,
        )
    if not age_match:
        age_match = re.search(r"(?:i am|i m|i'm|मैं)\s+(\d{1,3})\b", normalized)
    if age_match:
        age = int(age_match.group(1))
        if 1 <= age <= 120:
            facts["age"] = age

    income_match = re.search(
        r"(?:\bincome\b|\bsalary\b|\baay\b|आय|कमाई|वेतन)\s*(?:is|of|hai|है)?\s*(\d{3,8})\b",
        normalized,
    )
    if income_match:
        facts["income"] = int(income_match.group(1))
    else:
        parsed_income = _income_from_text(normalized)
        if parsed_income:
            facts["income"] = parsed_income

    for canonical, aliases in OCCUPATION_ALIASES.items():
        if any(alias in normalized for alias in aliases):
            facts["occupation"] = canonical
            break
    if any(token in normalized for token in ("जमीन", "भूमि", "land", "acre", "bigha", "बीघा", "खेत")):
        facts["has_land"] = True
        facts.setdefault("occupation", "farmer")

    for alias, state in STATE_ALIASES.items():
        if alias in normalized:
            facts["state"] = state
            break
    if "state" not in facts:
        for candidate in INDIAN_STATES:
            if candidate.lower() in normalized:
                facts["state"] = candidate
                break

    live = re.search(
        r"(?:live in|from|in|जिला|में रहता|में रहती|में रहते|का रहने वाला|की रहने वाली)\s+([a-zA-Z\u0900-\u097f]{3,})",
        normalized,
    )
    if live:
        place = live.group(1)
        for token, name in HI_DISTRICTS.items():
            if token in place or token in normalized:
                facts["district"] = name
                facts.setdefault("state", "Rajasthan")
                break

    for token, name in HI_DISTRICTS.items():
        if token in normalized:
            facts["district"] = name
            facts.setdefault("state", "Rajasthan")
            break
    if "district" not in facts:
        for district in RAJASTHAN_DISTRICTS:
            if re.search(rf"\b{district}\b", normalized):
                facts["district"] = district.title() if district != "ganganagar" else "Sri Ganganagar"
                facts.setdefault("state", "Rajasthan")
                break

    return facts


def fill_from_prompt(query: str, last_asked: Optional[str]) -> Dict[str, Any]:
    """Use the last question so a short reply still fills that field."""
    facts = extract_citizen_facts(query)
    if not last_asked:
        return facts
    compact = _normalize(_replace_hi_numbers(_digits(query or "")))
    if not compact:
        return facts
    if last_asked == "name" and not facts.get("full_name"):
        name = re.sub(r"\s+", " ", (query or "").strip())
        name = re.sub(r"^(?:i am|i'm|mera naam|मेरा नाम)\s+", "", name, flags=re.IGNORECASE)
        name = re.sub(r"\s+है$", "", name)
        lowered = name.lower()
        if (
            2 <= len(name) <= 40
            and not re.search(r"\d", name)
            and lowered not in _NAME_STOP
            and not re.search(r"\b(farmer|income|scheme|yojana)\b", lowered)
        ):
            facts["full_name"] = name.title() if name.isascii() else name
    elif last_asked == "mobile" and not facts.get("mobile"):
        mobile = extract_mobile(query or "")
        if not mobile:
            compact = re.sub(r"\D", "", query or "")
            if compact.startswith("91") and len(compact) == 12:
                compact = compact[2:]
            if re.fullmatch(r"[6-9]\d{9}", compact):
                mobile = compact
        if mobile:
            facts["mobile"] = mobile
    elif last_asked == "age" and facts.get("age") is None:
        match = re.search(r"\b(\d{1,3})\b", compact)
        if match:
            age = int(match.group(1))
            if 1 <= age <= 120:
                facts["age"] = age
    elif last_asked == "income" and facts.get("income") is None:
        parsed_income = _income_from_text(compact)
        if parsed_income:
            facts["income"] = parsed_income
    elif last_asked == "occupation" and not facts.get("occupation"):
        for canonical, aliases in OCCUPATION_ALIASES.items():
            if any(alias in compact for alias in aliases):
                facts["occupation"] = canonical
                break
        if not facts.get("occupation") and len(compact) >= 2:
            facts["occupation"] = "self-employed"
            facts["occupation_note"] = compact[:40]
    elif last_asked == "location" and not (facts.get("district") or facts.get("state")):
        place = compact[:40]
        for token, name in HI_DISTRICTS.items():
            if token in compact:
                facts["district"] = name
                facts["state"] = "Rajasthan"
                break
        if "district" not in facts:
            for district in RAJASTHAN_DISTRICTS:
                if district in compact:
                    facts["district"] = district.title() if district != "ganganagar" else "Sri Ganganagar"
                    facts["state"] = "Rajasthan"
                    break
        if "district" not in facts and place:
            facts["district"] = place.title() if place.isascii() else place
            facts["state"] = "Rajasthan"
    return facts


def parse_query(query: str, user_profile: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Extract intent, scheme mentions, occupation, state, and category."""
    raw = query or ""
    normalized = _normalize(raw)
    profile = user_profile or {}

    mentioned_ids: List[str] = []
    alias_index = _alias_index()
    # Longest alias first so "pm kisan" wins over "kisan"
    for alias in sorted(alias_index, key=len, reverse=True):
        if alias in normalized and alias_index[alias] not in mentioned_ids:
            mentioned_ids.append(alias_index[alias])

    facts = extract_citizen_facts(raw)
    occupation = facts.get("occupation") or profile.get("occupation")
    state = facts.get("state") or profile.get("state")
    age = facts.get("age") if facts.get("age") is not None else profile.get("age")
    income = facts.get("income") if facts.get("income") is not None else profile.get("income")
    district = facts.get("district") or profile.get("district")
    full_name = facts.get("full_name") or profile.get("full_name")
    mobile = facts.get("mobile") or profile.get("mobile")

    category = None
    for candidate in SCHEME_CATEGORIES:
        if candidate.lower() in normalized:
            category = candidate
            break

    intent = "general_query"
    confidence = 0.55
    if mentioned_ids and re.search(r"\b(what is|tell me|about|details)\b", normalized):
        intent = "scheme_info"
        confidence = 0.9
    for name, patterns in INTENT_PATTERNS.items():
        if any(re.search(pattern, normalized) for pattern in patterns):
            intent = name
            confidence = 0.82
            break
    if mentioned_ids and intent == "general_query":
        intent = "scheme_info"
        confidence = 0.75
    if occupation and intent == "general_query":
        intent = "eligibility_check"
        confidence = 0.7

    return {
        "intent": intent,
        "confidence": confidence,
        "scheme_ids": mentioned_ids,
        "occupation": occupation,
        "state": state,
        "age": age,
        "income": income,
        "district": district,
        "full_name": full_name,
        "mobile": mobile,
        "has_land": facts.get("has_land") if facts.get("has_land") is not None else profile.get("has_land"),
        "category": category,
        "normalized_query": normalized,
        "entities": {
            "scheme_name": mentioned_ids[0] if mentioned_ids else None,
            "category": category,
            "state": state,
            "occupation": occupation,
            "age": age,
            "income": income,
            "district": district,
            "full_name": full_name,
            "mobile": mobile,
        },
    }

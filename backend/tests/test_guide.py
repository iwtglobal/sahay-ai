import asyncio

import pytest

from app.agents.orchestrator import AgentOrchestrator, guide_stage_for
from app.core.config import get_settings
from app.db import users as user_db
from app.rag.query_parser import extract_citizen_facts, fill_from_prompt


@pytest.fixture(autouse=True)
def isolate_user_db(tmp_path, monkeypatch):
    monkeypatch.setenv("USER_DB_PATH", str(tmp_path / "users.db"))
    get_settings.cache_clear()
    user_db._connection = None
    yield
    user_db._connection = None
    get_settings.cache_clear()


def test_spoken_hindi_numbers_fill_age_and_income():
    facts = extract_citizen_facts("मेरी उम्र पैंतीस साल है")
    assert facts["age"] == 35
    income = extract_citizen_facts("घर की आय एक लाख पचास हजार रुपये है")
    assert income["income"] == 150000
    assert fill_from_prompt("पैंतीस", "age")["age"] == 35
    assert fill_from_prompt("एक लाख पचास हजार", "income")["income"] == 150000


def test_one_spoken_reply_fills_age_income_work_and_place():
    facts = extract_citizen_facts(
        "मेरी उम्र 42 साल है, आय 180000 है, मैं किसान हूँ, जयपुर में रहता हूँ"
    )
    assert facts["age"] == 42
    assert facts["income"] == 180000
    assert facts["occupation"] == "farmer"
    assert facts["district"] == "Jaipur"
    assert facts["state"] == "Rajasthan"
    assert extract_citizen_facts("मैं जयपुर में रहता हूँ")["district"] == "Jaipur"


def test_hindi_story_keeps_name_age_land_and_place():
    facts = extract_citizen_facts(
        "मेरा नाम सोहन सोनी है मेरी उम्र 45 साल है और मेरे पास जमीन है जयपुर"
    )
    assert facts["full_name"] == "सोहन सोनी"
    assert facts["age"] == 45
    assert facts["occupation"] == "farmer"
    assert facts["has_land"] is True
    assert facts["district"] == "Jaipur"
    assert fill_from_prompt("45", "age")["age"] == 45
    assert fill_from_prompt("जयपुर", "location")["district"] == "Jaipur"
    assert fill_from_prompt("150000", "income")["income"] == 150000
    assert fill_from_prompt("सोहन सोनी", "name")["full_name"] == "सोहन सोनी"
    assert fill_from_prompt("9876543210", "mobile")["mobile"] == "9876543210"
    assert extract_citizen_facts("मेरा मोबाइल 9876543210 है")["mobile"] == "9876543210"
    assert (
        extract_citizen_facts(
            "My name is Sohan Soni, mobile 9876543210, I am 42, farmer in Rajasthan"
        )["full_name"]
        == "Sohan Soni"
    )


def test_missing_age_stays_in_collect_profile():
    assert guide_stage_for({"income": 180000}, "eligibility_check") == "collect_profile"
    full = {
        "full_name": "Sohan Soni",
        "mobile": "9876543210",
        "age": 42,
        "income": 180000,
        "occupation": "farmer",
        "state": "Rajasthan",
    }
    assert guide_stage_for(full, "eligibility_check") == "match_schemes"
    assert guide_stage_for({"full_name": "Sohan Soni"}, "eligibility_check") == "collect_profile"


def test_chat_asks_only_missing_after_full_hindi_story(monkeypatch):
    from app.agents import orchestrator as orchestrator_mod

    monkeypatch.setattr(orchestrator_mod.settings, "groq_api_key", "")
    agent = AgentOrchestrator()

    async def run():
        await agent.process("नमस्ते", language="hi", session_id="sohan-1")
        reply = await agent.process(
            "मेरा नाम सोहन सोनी है मेरी उम्र 45 साल है और मेरे पास जमीन है जयपुर",
            language="hi",
            session_id="sohan-1",
        )
        profile = reply["user_profile"]
        assert profile["age"] == 45
        assert profile["full_name"] == "सोहन सोनी"
        assert profile["occupation"] == "farmer"
        assert profile["district"] == "Jaipur"
        assert reply["guide_stage"] == "collect_profile"
        assert "मोबाइल" in reply["response"]
        assert "उम्र कितनी" not in reply["response"]

        numbered = await agent.process("9876543210", language="hi", session_id="sohan-1")
        assert numbered["user_profile"]["mobile"] == "9876543210"
        assert "आय" in numbered["response"]
        assert "समझ गया:" not in numbered["response"]
        assert "•" not in numbered["response"]
        assert "सोहन सोनी जी" in numbered["response"]
        assert numbered["response"].endswith("?") or "बताइए" in numbered["response"]
        assert numbered["spoken_text"] == "अब बताइए, आपके घर की सालाना आय कितने रुपये है?"
        assert "सोहन सोनी जी" not in numbered["spoken_text"]

        done = await agent.process("150000", language="hi", session_id="sohan-1")
        assert done["user_profile"]["income"] == 150000
        assert done["guide_stage"] == "match_schemes"

    asyncio.run(run())


def test_rajasthan_schemes_rank_ahead_of_central():
    from app.knowledge.catalog import load_catalog
    from app.agents.orchestrator import AgentOrchestrator

    catalog = load_catalog()
    assert any(item["id"] == "raj-palanhar" for item in catalog)
    assert any(item["id"] == "raj-mksn" for item in catalog)
    agent = AgentOrchestrator()
    hits = agent._ranked_hits(
        {"age": 45, "income": 180000, "occupation": "farmer", "state": "Rajasthan", "has_land": True}
    )
    ids = [item["id"] for item in hits]
    assert "raj-mksn" in ids
    state_first = next(item["scheme"].get("scheme_type") for item in hits)
    assert state_first == "state"


def test_chat_keeps_profile_and_matches_schemes(monkeypatch):
    from app.agents import orchestrator as orchestrator_mod

    monkeypatch.setattr(orchestrator_mod.settings, "groq_api_key", "")
    agent = AgentOrchestrator()

    async def run():
        first = await agent.process("hello", language="en", session_id="guide-1")
        assert first["guide_stage"] == "collect_profile"
        assert first["user_profile"].get("age") in (None, "")
        assert "full name" in first["response"].lower()

        second = await agent.process(
            "My name is Sohan Soni, mobile 9876543210, I am 42, income 180000, farmer in Rajasthan",
            language="en",
            session_id="guide-1",
        )
        assert second["guide_stage"] == "match_schemes"
        assert second["user_profile"]["age"] == 42
        assert second["user_profile"]["income"] == 180000
        assert second["user_profile"]["occupation"] == "farmer"
        assert second["user_profile"]["state"] == "Rajasthan"
        assert second["user_profile"]["full_name"] == "Sohan Soni"
        assert second["user_profile"]["mobile"] == "9876543210"
        saved = user_db.get_user_by_mobile("9876543210")
        assert saved is not None
        assert saved["full_name"] == "Sohan Soni"
        farmer_ids = {card["id"] for card in second["schemes"]}
        assert "raj-mksn" in farmer_ids
        assert farmer_ids & {"pm-kisan", "pmfby", "kcc"}
        assert any(
            any("aadhaar" in (doc.get("name") or "").lower() for doc in card.get("documents_required") or [])
            for card in second["schemes"]
        )

        third = await agent.process("What can I get?", language="en", session_id="guide-1")
        assert third["user_profile"]["age"] == 42
        assert third["user_profile"]["income"] == 180000
        assert third["guide_stage"] == "match_schemes"

        handoff = await agent.process(
            "How do I apply for PM-KISAN?",
            language="en",
            session_id="guide-1",
        )
        assert handoff["guide_stage"] == "handoff"
        assert handoff["schemes"][0]["id"] == "pm-kisan"
        assert "pmkisan.gov.in" in handoff["response"]
        assert "e-Mitra" in handoff["response"]
        assert "does not sign you in" in handoff["response"]

    asyncio.run(run())

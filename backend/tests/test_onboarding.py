from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.db import users as user_db
from app.main import app


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("USER_DB_PATH", str(tmp_path / "users.db"))
    monkeypatch.setenv("KYC_UPLOAD_DIR", str(tmp_path / "kyc"))
    get_settings.cache_clear()
    user_db._connection = None
    with TestClient(app) as test_client:
        yield test_client
    user_db._connection = None
    get_settings.cache_clear()


def _signup(client: TestClient, mobile: str = "9876543210"):
    requested = client.post("/api/v1/users/otp/request", json={"mobile": mobile})
    assert requested.status_code == 200
    otp = requested.json()["otp"]
    verified = client.post(
        "/api/v1/users/otp/verify", json={"mobile": mobile, "otp": otp}
    )
    assert verified.status_code == 200
    token = verified.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}, verified.json()["user"]


def test_otp_is_shown_on_screen(client):
    response = client.post("/api/v1/users/otp/request", json={"mobile": "9123456789"})
    assert response.status_code == 200
    body = response.json()
    assert body["delivery"] == "on_screen"
    assert len(body["otp"]) == 6


def test_profile_kyc_and_eligibility_wizard(client, tmp_path):
    headers, user = _signup(client)
    assert user["onboarding_step"] == "profile"

    profile = client.patch(
        "/api/v1/users/profile",
        headers=headers,
        json={
            "full_name": "Sunita Devi",
            "father_name": "Ram Lal",
            "age": 42,
            "gender": "female",
            "state": "Rajasthan",
            "district": "Dausa",
        },
    )
    assert profile.status_code == 200
    assert profile.json()["user"]["full_name"] == "Sunita Devi"

    aadhaar = client.post(
        "/api/v1/users/kyc/aadhaar",
        headers=headers,
        json={"aadhaar_number": "234567890123", "consent": True},
    )
    assert aadhaar.status_code == 200
    aadhaar_body = aadhaar.json()
    assert aadhaar_body["kyc"]["response"]["mode"] == "prototype"
    assert aadhaar_body["kyc"]["response"]["masked_uid"].endswith("0123")

    janaadhaar = client.post(
        "/api/v1/users/kyc/janaadhaar",
        headers=headers,
        json={"janaadhaar_id": "RJDAUSA001", "consent": True},
    )
    assert janaadhaar.status_code == 200
    assert janaadhaar.json()["kyc"]["response"]["provider"] == "janaadhaar"

    sample = tmp_path / "passbook.pdf"
    sample.write_bytes(b"%PDF-1.4 demo")
    with sample.open("rb") as handle:
        uploaded = client.post(
            "/api/v1/users/documents",
            headers=headers,
            files={"file": ("passbook.pdf", handle, "application/pdf")},
            data={"doc_type": "bank_passbook"},
        )
    assert uploaded.status_code == 200

    eligibility = client.post(
        "/api/v1/users/onboarding/eligibility",
        headers=headers,
        json={
            "age": 42,
            "gender": "female",
            "state": "Rajasthan",
            "income": 80000,
            "occupation": "unemployed",
            "is_bpl": True,
            "has_land": False,
        },
    )
    assert eligibility.status_code == 200
    body = eligibility.json()
    assert body["user"]["onboarding_step"] == "complete"
    assert "schemes" in body["eligibility"]


def test_wizard_save_resume_and_dashboard(client):
    headers, _user = _signup(client, "9988776655")
    saved = client.put(
        "/api/v1/users/wizard",
        headers=headers,
        json={
            "screen": "profile",
            "elig_step": 1,
            "language": "hi",
            "furthest": "profile",
            "profile": {
                "full_name": "Sunita Devi",
                "father_name": "Ram Lal",
                "dob": "1984-06-15",
                "gender": "female",
                "district": "Dausa",
                "pincode": "303303",
                "state": "Rajasthan",
            },
            "elig_form": {"age": "42", "occupation": "unemployed"},
        },
    )
    assert saved.status_code == 200
    user = saved.json()["user"]
    assert user["wizard"]["screen"] == "profile"
    assert user["wizard"]["elig_step"] == 1
    assert user["preferred_language"] == "hi"
    assert user["full_name"] == "Sunita Devi"

    me = client.get("/api/v1/users/me", headers=headers)
    assert me.json()["user"]["wizard"]["furthest"] == "profile"

    client.post(
        "/api/v1/users/activity",
        headers=headers,
        json={"kind": "chat", "title": "Widow pension?", "detail": "Asked in Hindi"},
    )
    dash = client.get("/api/v1/users/dashboard", headers=headers)
    assert dash.status_code == 200
    body = dash.json()
    assert body["counts"]["chat"] >= 1
    assert body["counts"]["wizard"] >= 1


def test_bhashini_prototype_status(client):
    response = client.get("/api/v1/voice/bhashini/status")
    assert response.status_code == 200
    assert response.json()["mode"] == "prototype"


def test_voice_status(client):
    response = client.get("/api/v1/voice/status")
    assert response.status_code == 200
    body = response.json()
    assert "sarvam" in body
    assert "groq" in body
    assert "cloud" in body
    assert body["cloud"] == (body["sarvam"] or body["groq"])

"""Prototype Aadhaar and Jan Aadhaar lookups until live APIs are available."""

from __future__ import annotations

import hashlib
from datetime import date
from typing import Any, Dict

RAJASTHAN_DISTRICTS = [
    "Jaipur",
    "Dausa",
    "Alwar",
    "Ajmer",
    "Jodhpur",
    "Udaipur",
    "Bikaner",
    "Kota",
    "Bharatpur",
    "Sikar",
]


def mask_aadhaar(number: str) -> str:
    digits = "".join(ch for ch in number if ch.isdigit())
    last4 = digits[-4:] if len(digits) >= 4 else digits
    return f"XXXX-XXXX-{last4}"


def mask_janaadhaar(value: str) -> str:
    cleaned = value.strip().upper()
    if len(cleaned) <= 4:
        return cleaned
    return f"{'*' * (len(cleaned) - 4)}{cleaned[-4:]}"


def _seed(value: str) -> int:
    digest = hashlib.sha256(value.encode("utf-8")).hexdigest()
    return int(digest[:8], 16)


def prototype_aadhaar(number: str, profile: Dict[str, Any] | None = None) -> Dict[str, Any]:
    digits = "".join(ch for ch in number if ch.isdigit())
    seed = _seed(digits or "0000")
    district = RAJASTHAN_DISTRICTS[seed % len(RAJASTHAN_DISTRICTS)]
    gender = (profile or {}).get("gender") or ("female" if seed % 2 else "male")
    name = (profile or {}).get("full_name") or ("Sunita Devi" if gender == "female" else "Ramesh Kumar")
    year = 1965 + (seed % 40)
    return {
        "provider": "uidai",
        "mode": "prototype",
        "verified": True,
        "masked_uid": mask_aadhaar(digits),
        "name": name,
        "dob": (profile or {}).get("dob") or f"{year}-0{(seed % 9) + 1}-1{(seed % 8) + 1}",
        "gender": "F" if gender == "female" else "M",
        "address": {
            "house": str((seed % 120) + 1),
            "street": "Ward 4, Gandhi Nagar",
            "district": district,
            "state": "Rajasthan",
            "pincode": str(302000 + (seed % 900)),
        },
        "photo_available": False,
        "note": "Sample UIDAI-shaped payload. Replace with eKYC once API access is granted.",
    }


def prototype_janaadhaar(janaadhaar_id: str, profile: Dict[str, Any] | None = None) -> Dict[str, Any]:
    seed = _seed(janaadhaar_id.strip().upper())
    district = RAJASTHAN_DISTRICTS[seed % len(RAJASTHAN_DISTRICTS)]
    gender = (profile or {}).get("gender") or ("female" if seed % 2 else "male")
    name = (profile or {}).get("full_name") or ("Sunita Devi" if gender == "female" else "Ramesh Kumar")
    age = (profile or {}).get("age") or (28 + seed % 40)
    dob = (profile or {}).get("dob")
    if not dob:
        today = date.today()
        dob = f"{today.year - int(age)}-06-15"
    bpl = bool((profile or {}).get("is_bpl")) if profile and profile.get("is_bpl") is not None else seed % 3 == 0
    return {
        "provider": "janaadhaar",
        "mode": "prototype",
        "verified": True,
        "masked_id": mask_janaadhaar(janaadhaar_id),
        "family_id": f"RJ-FAM-{(seed % 900000) + 100000}",
        "head_of_family": name,
        "district": district,
        "block": "Pilot Block",
        "state": "Rajasthan",
        "category": ["General", "OBC", "SC", "ST"][seed % 4],
        "bpl": bpl,
        "members": [
            {
                "name": name,
                "relation": "self",
                "age": int(age),
                "gender": gender,
                "dob": dob,
            },
            {
                "name": "Household member",
                "relation": "spouse" if gender == "female" else "spouse",
                "age": max(18, int(age) - 3),
                "gender": "male" if gender == "female" else "female",
            },
        ],
        "suggested_profile": {
            "full_name": name,
            "age": int(age),
            "dob": dob,
            "gender": gender,
            "state": "Rajasthan",
            "district": district,
            "is_bpl": bpl,
            "caste_category": ["general", "obc", "sc", "st"][seed % 4],
        },
        "note": "Sample Jan Aadhaar family payload. Live Raj Sewa Dwaar lookup is not connected.",
    }

"""Fetch Rajasthan Jan Soochna listings and write catalog JSON.

Official API (POST JSON):
  https://jansoochna.rajasthan.gov.in/api/api/JansoochnaCommonAPI/GetSchemes
  https://jansoochna.rajasthan.gov.in/api/api/JansoochnaCommonAPI/GetServices
  https://jansoochna.rajasthan.gov.in/api/api/JansoochnaCommonAPI/GetDepartment

Run from backend/:
  python scripts/sync_jansoochna.py
"""

from __future__ import annotations

import json
import re
import sys
from datetime import date
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT / "data" / "rajasthan"
KNOWLEDGE = ROOT / "app" / "knowledge"
API = "https://jansoochna.rajasthan.gov.in/api/api/"
PORTAL = "https://jansoochna.rajasthan.gov.in/information/schemes"

CATEGORY_HINTS = (
    ("Agriculture", ("agricult", "kisan", "farm", "crop", "horticult", "animal husband", "fisher")),
    ("Health", ("health", "ayush", "ayurved", "medical", "arogya")),
    ("Education", ("education", "school", "scholarship", "bser", "student", "technical education")),
    ("Social Welfare", ("social", "pension", "sje", "justice", "empower")),
    ("Women & Child", ("women", "child", "palanhar", "girl")),
    ("Employment", ("employ", "labour", "skill", "rozgar")),
    ("Housing", ("housing", "awas")),
    ("Rural Development", ("rural", "panchayat")),
)


def post_json(path: str, body: dict | None = None) -> dict:
    req = Request(
        API + path,
        data=json.dumps(body or {}).encode(),
        headers={
            "Content-Type": "application/json",
            "User-Agent": "RajSaarthi/1.0 (scheme sync; +official portal)",
        },
        method="POST",
    )
    with urlopen(req, timeout=90) as response:
        return json.loads(response.read().decode())


def slug(text: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")
    return cleaned[:70] or "scheme"


def category_for(name: str, department: str) -> str:
    blob = f"{name} {department}".lower()
    for category, hints in CATEGORY_HINTS:
        if any(hint in blob for hint in hints):
            return category
    return "General"


def catalog_record(scheme: dict, department: str, services: list[dict]) -> dict:
    name = (scheme.get("schemeName") or "").strip()
    sid = scheme.get("schemeId")
    links = [
        {
            "name": (item.get("serviceName") or "").strip(),
            "service_id": item.get("serviceId"),
            "service_type": item.get("serviceTypeName"),
        }
        for item in services
        if (item.get("serviceName") or "").strip()
    ][:12]
    link_line = "; ".join(item["name"] for item in links[:6])
    return {
        "id": f"raj-js-{sid}",
        "name": name,
        "full_name": name,
        "name_hindi": "",
        "aliases": [name.lower()],
        "category": category_for(name, department),
        "scheme_type": "state",
        "ministry": department or "Government of Rajasthan",
        "description": (
            f"Rajasthan listing on Jan Soochna ({department or 'state department'}). "
            "Open the official portal for the current rule, status, or PDF."
        ),
        "benefits": "As published on Jan Soochna for this listing.",
        "benefit_amount": "See official portal",
        "eligibility_summary": "Rajasthan resident. Confirm detailed eligibility on Jan Soochna.",
        "eligibility": {"states": ["Rajasthan"]},
        "documents_required": [
            {
                "name": "Jan Aadhaar / Aadhaar",
                "description": "Usually required for Rajasthan services",
                "is_mandatory": True,
            }
        ],
        "application_process": link_line or "Use Jan Soochna or e-Mitra.",
        "apply_url": PORTAL,
        "helpline": None,
        "tags": ["rajasthan", "jansoochna", slug(department or "state")],
        "associated_links": links,
        "jansoochna_scheme_id": sid,
        "jansoochna_department_id": scheme.get("departmentId"),
        "last_updated": date.today().isoformat(),
        "source": "jansoochna.rajasthan.gov.in GetSchemes/GetServices",
    }


def build() -> dict:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    schemes_raw = post_json("JansoochnaCommonAPI/GetSchemes")
    services_raw = post_json("JansoochnaCommonAPI/GetServices")
    depts_raw = post_json("JansoochnaCommonAPI/GetDepartment")
    (RAW_DIR / "jansoochna_schemes.json").write_text(
        json.dumps(schemes_raw, ensure_ascii=False, indent=2)
    )
    (RAW_DIR / "jansoochna_services.json").write_text(
        json.dumps(services_raw, ensure_ascii=False, indent=2)
    )
    (RAW_DIR / "jansoochna_departments.json").write_text(
        json.dumps(depts_raw, ensure_ascii=False, indent=2)
    )

    schemes = (schemes_raw.get("data") or {}).get("schemes") or []
    services = (services_raw.get("data") or {}).get("services") or []
    departments = {
        item["departmentId"]: item.get("departmentName") or ""
        for item in (depts_raw.get("data") or {}).get("departments") or []
    }
    by_scheme: dict[int, list] = {}
    for item in services:
        by_scheme.setdefault(item.get("schemeId"), []).append(item)

    records = []
    for scheme in schemes:
        if not scheme.get("isActive", True):
            continue
        dept = departments.get(scheme.get("departmentId"), "")
        records.append(catalog_record(scheme, dept, by_scheme.get(scheme.get("schemeId"), [])))

    out = KNOWLEDGE / "rajasthan_jansoochna.json"
    out.write_text(json.dumps(records, ensure_ascii=False, indent=2))
    return {
        "schemes": len(schemes),
        "services": len(services),
        "departments": len(departments),
        "catalog_records": len(records),
        "output": str(out),
    }


def main() -> int:
    summary = build()
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())

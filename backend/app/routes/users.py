"""Citizen onboarding, KYC, and document APIs."""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import BaseModel, Field

from app.core.auth import create_access_token, require_citizen
from app.core.config import INDIAN_STATES, get_settings
from app.db import users as user_db
from app.routes.schemes import ranked_eligible_schemes
from app.services import identity, otp as otp_service

router = APIRouter()

MOBILE_RE = re.compile(r"^[6-9]\d{9}$")
AADHAAR_RE = re.compile(r"^\d{12}$")
JANAADHAAR_RE = re.compile(r"^[A-Za-z0-9]{8,16}$")
ALLOWED_DOC_TYPES = {
    "aadhaar",
    "janaadhaar",
    "bank_passbook",
    "photo",
    "ration_card",
    "income_certificate",
    "other",
}
ALLOWED_MIME = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024


class OtpRequest(BaseModel):
    mobile: str = Field(..., examples=["9876543210"])


class OtpVerifyRequest(BaseModel):
    mobile: str
    otp: str


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = None
    father_name: Optional[str] = None
    email: Optional[str] = None
    dob: Optional[str] = None
    gender: Optional[str] = None
    age: Optional[int] = None
    state: Optional[str] = None
    district: Optional[str] = None
    pincode: Optional[str] = None
    occupation: Optional[str] = None
    income: Optional[float] = None
    is_bpl: Optional[bool] = None
    has_land: Optional[bool] = None
    caste_category: Optional[str] = None
    onboarding_step: Optional[str] = None
    preferred_language: Optional[str] = None


class AadhaarVerifyRequest(BaseModel):
    aadhaar_number: str
    consent: bool = False


class JanaadhaarVerifyRequest(BaseModel):
    janaadhaar_id: str
    consent: bool = False


class WizardSaveRequest(BaseModel):
    screen: str
    elig_step: int = 0
    profile: Dict[str, Any] = Field(default_factory=dict)
    elig_form: Dict[str, Any] = Field(default_factory=dict)
    language: Optional[str] = None
    furthest: Optional[str] = None


class ActivityRequest(BaseModel):
    kind: str
    title: str
    detail: str = ""
    ref: str = ""


class EligibilitySaveRequest(BaseModel):
    age: Optional[int] = None
    gender: Optional[str] = None
    state: Optional[str] = None
    district: Optional[str] = None
    income: Optional[float] = None
    occupation: Optional[str] = None
    caste_category: Optional[str] = None
    is_bpl: Optional[bool] = None
    has_land: Optional[bool] = None


def _normalize_mobile(raw: str) -> str:
    digits = re.sub(r"\D", "", raw or "")
    if digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    if not MOBILE_RE.match(digits):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Enter a valid 10-digit Indian mobile number",
        )
    return digits


def _token_for(user: Dict[str, Any]) -> str:
    return create_access_token(
        {"sub": user["id"], "role": "citizen", "mobile": user["mobile"]}
    )


def _public_user(user: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": user["id"],
        "mobile": user["mobile"],
        "full_name": user.get("full_name"),
        "father_name": user.get("father_name"),
        "email": user.get("email"),
        "dob": user.get("dob"),
        "gender": user.get("gender"),
        "age": user.get("age"),
        "state": user.get("state"),
        "district": user.get("district"),
        "pincode": user.get("pincode"),
        "occupation": user.get("occupation"),
        "income": user.get("income"),
        "is_bpl": bool(user.get("is_bpl")),
        "has_land": bool(user.get("has_land")),
        "caste_category": user.get("caste_category"),
        "onboarding_step": user.get("onboarding_step") or "profile",
        "preferred_language": user.get("preferred_language") or "en",
        "wizard": user.get("wizard") or {},
    }


def _current_user(payload: dict) -> Dict[str, Any]:
    user = user_db.get_user(payload["sub"])
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user


def _run_eligibility(profile: Dict[str, Any]) -> Dict[str, Any]:
    top = [item.model_dump() for item in ranked_eligible_schemes(profile, limit=10)]
    return {
        "success": True,
        "user_profile": profile,
        "total_eligible": len(top),
        "schemes": top,
    }


@router.post("/otp/request")
async def request_otp(body: OtpRequest):
    mobile = _normalize_mobile(body.mobile)
    code, expires_at = otp_service.issue_otp(mobile)
    settings = get_settings()
    payload: Dict[str, Any] = {
        "success": True,
        "mobile": mobile,
        "expires_at": expires_at,
        "message": "OTP generated. Enter the code shown on screen.",
    }
    if settings.otp_show_on_screen:
        payload["otp"] = code
        payload["delivery"] = "on_screen"
    else:
        payload["delivery"] = "sms"
    return payload


@router.post("/otp/verify")
async def verify_otp(body: OtpVerifyRequest):
    mobile = _normalize_mobile(body.mobile)
    if not otp_service.verify_otp(mobile, body.otp.strip()):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired OTP")

    user = user_db.get_user_by_mobile(mobile)
    created = False
    if not user:
        user = user_db.create_user(str(uuid.uuid4()), mobile)
        created = True

    return {
        "success": True,
        "created": created,
        "access_token": _token_for(user),
        "token_type": "bearer",
        "user": _public_user(user),
    }


@router.get("/me")
async def me(payload: dict = Depends(require_citizen)):
    user = _current_user(payload)
    return {
        "success": True,
        "user": _public_user(user),
        "kyc": user_db.list_kyc(user["id"])[:6],
        "documents": user_db.list_documents(user["id"]),
    }


@router.patch("/profile")
async def update_profile(
    body: ProfileUpdateRequest, payload: dict = Depends(require_citizen)
):
    user = _current_user(payload)
    data = body.model_dump(exclude_unset=True)
    if data.get("state") and data["state"] not in INDIAN_STATES:
        raise HTTPException(status_code=400, detail="Unknown state")
    updated = user_db.update_user(user["id"], data)
    return {"success": True, "user": _public_user(updated)}


@router.post("/kyc/aadhaar")
async def verify_aadhaar(
    body: AadhaarVerifyRequest, payload: dict = Depends(require_citizen)
):
    if not body.consent:
        raise HTTPException(status_code=400, detail="Consent is required to run Aadhaar eKYC")
    digits = re.sub(r"\D", "", body.aadhaar_number)
    if not AADHAAR_RE.match(digits):
        raise HTTPException(status_code=400, detail="Aadhaar number must be 12 digits")

    user = _current_user(payload)
    sample = identity.prototype_aadhaar(digits, user)
    record = user_db.save_kyc(
        user["id"],
        "aadhaar",
        "verified",
        sample["masked_uid"],
        {"consent": True, "masked_uid": sample["masked_uid"]},
        sample,
    )
    updates: Dict[str, Any] = {"onboarding_step": "janaadhaar"}
    if not user.get("full_name"):
        updates["full_name"] = sample["name"]
    if not user.get("dob"):
        updates["dob"] = sample["dob"]
    if not user.get("gender"):
        updates["gender"] = "female" if sample["gender"] == "F" else "male"
    if not user.get("state"):
        updates["state"] = sample["address"]["state"]
    if not user.get("district"):
        updates["district"] = sample["address"]["district"]
    if not user.get("pincode"):
        updates["pincode"] = sample["address"]["pincode"]
    updated = user_db.update_user(user["id"], updates)
    return {"success": True, "kyc": record, "user": _public_user(updated)}


@router.post("/kyc/janaadhaar")
async def verify_janaadhaar(
    body: JanaadhaarVerifyRequest, payload: dict = Depends(require_citizen)
):
    if not body.consent:
        raise HTTPException(status_code=400, detail="Consent is required to look up Jan Aadhaar")
    value = body.janaadhaar_id.strip()
    if not JANAADHAAR_RE.match(value):
        raise HTTPException(status_code=400, detail="Enter a valid Jan Aadhaar ID")

    user = _current_user(payload)
    sample = identity.prototype_janaadhaar(value, user)
    record = user_db.save_kyc(
        user["id"],
        "janaadhaar",
        "verified",
        sample["masked_id"],
        {"consent": True, "masked_id": sample["masked_id"]},
        sample,
    )
    suggested = sample["suggested_profile"]
    updates = {
        "onboarding_step": "documents",
        "full_name": user.get("full_name") or suggested["full_name"],
        "age": user.get("age") or suggested["age"],
        "dob": user.get("dob") or suggested["dob"],
        "gender": user.get("gender") or suggested["gender"],
        "state": user.get("state") or suggested["state"],
        "district": user.get("district") or suggested["district"],
        "is_bpl": user.get("is_bpl") if user.get("is_bpl") else suggested["is_bpl"],
        "caste_category": user.get("caste_category") or suggested["caste_category"],
    }
    updated = user_db.update_user(user["id"], updates)
    return {"success": True, "kyc": record, "user": _public_user(updated)}


@router.post("/documents")
async def upload_document(
    doc_type: str = Form(...),
    file: UploadFile = File(...),
    payload: dict = Depends(require_citizen),
):
    if doc_type not in ALLOWED_DOC_TYPES:
        raise HTTPException(status_code=400, detail="Unsupported document type")
    user = _current_user(payload)
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Empty file")
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File must be 5 MB or smaller")
    mime = file.content_type or "application/octet-stream"
    if mime not in ALLOWED_MIME:
        raise HTTPException(status_code=400, detail="Upload a PDF, JPG, PNG, or WebP file")

    settings = get_settings()
    folder = Path(settings.kyc_upload_path) / user["id"]
    folder.mkdir(parents=True, exist_ok=True)
    suffix = Path(file.filename or "document").suffix.lower() or ".bin"
    stored = f"{uuid.uuid4().hex}{suffix}"
    (folder / stored).write_bytes(contents)
    record = user_db.save_document(
        {
            "id": str(uuid.uuid4()),
            "user_id": user["id"],
            "doc_type": doc_type,
            "original_name": file.filename or stored,
            "stored_name": stored,
            "mime_type": mime,
            "size_bytes": len(contents),
            "uploaded_at": datetime.now(timezone.utc).isoformat(),
        }
    )
    user_db.update_user(user["id"], {"onboarding_step": "eligibility"})
    return {
        "success": True,
        "document": {
            "id": record["id"],
            "doc_type": record["doc_type"],
            "original_name": record["original_name"],
            "mime_type": record["mime_type"],
            "size_bytes": record["size_bytes"],
            "uploaded_at": record["uploaded_at"],
        },
    }


@router.get("/documents")
async def documents(payload: dict = Depends(require_citizen)):
    user = _current_user(payload)
    return {"success": True, "documents": user_db.list_documents(user["id"])}


@router.post("/onboarding/eligibility")
async def save_eligibility(
    body: EligibilitySaveRequest, payload: dict = Depends(require_citizen)
):
    user = _current_user(payload)
    profile = body.model_dump(exclude_unset=True)
    merged = {
        "age": profile.get("age", user.get("age")),
        "gender": profile.get("gender", user.get("gender")),
        "state": profile.get("state", user.get("state")),
        "district": profile.get("district", user.get("district")),
        "income": profile.get("income", user.get("income")),
        "occupation": profile.get("occupation", user.get("occupation")),
        "caste_category": profile.get("caste_category", user.get("caste_category")),
        "is_bpl": profile.get("is_bpl", bool(user.get("is_bpl"))),
        "has_land": profile.get("has_land", bool(user.get("has_land"))),
    }
    result = _run_eligibility(merged)
    user_db.save_eligibility_run(user["id"], merged, result)
    updated = user_db.update_user(user["id"], {**merged, "onboarding_step": "complete"})
    return {
        "success": True,
        "user": _public_user(updated),
        "eligibility": result,
    }


@router.put("/wizard")
async def save_wizard(body: WizardSaveRequest, payload: dict = Depends(require_citizen)):
    user = _current_user(payload)
    snapshot = {
        "screen": body.screen,
        "elig_step": body.elig_step,
        "profile": body.profile,
        "elig_form": body.elig_form,
        "furthest": body.furthest or body.screen,
        "saved_at": datetime.now(timezone.utc).isoformat(),
    }
    fields: Dict[str, Any] = {
        "wizard_json": json.dumps(snapshot),
        "onboarding_step": body.screen,
    }
    if body.language:
        fields["preferred_language"] = body.language
    if body.profile.get("full_name"):
        fields["full_name"] = body.profile["full_name"]
    if body.profile.get("father_name"):
        fields["father_name"] = body.profile["father_name"]
    if body.profile.get("dob"):
        fields["dob"] = body.profile["dob"]
    if body.profile.get("gender"):
        fields["gender"] = body.profile["gender"]
    if body.profile.get("district"):
        fields["district"] = body.profile["district"]
    if body.profile.get("pincode"):
        fields["pincode"] = body.profile["pincode"]
    if body.profile.get("state"):
        fields["state"] = body.profile["state"]
    updated = user_db.update_user(user["id"], fields)
    user_db.log_activity(
        user["id"],
        "wizard",
        f"Saved {body.screen}",
        snapshot["saved_at"],
        body.screen,
    )
    return {"success": True, "user": _public_user(updated)}


@router.post("/activity")
async def record_activity(body: ActivityRequest, payload: dict = Depends(require_citizen)):
    user = _current_user(payload)
    if body.kind not in {"search", "chat", "application", "wizard"}:
        raise HTTPException(status_code=400, detail="Unknown activity kind")
    event = user_db.log_activity(user["id"], body.kind, body.title, body.detail, body.ref)
    return {"success": True, "event": event}


@router.get("/dashboard")
async def dashboard(payload: dict = Depends(require_citizen)):
    user = _current_user(payload)
    activity = user_db.list_activity(user["id"])
    counts = user_db.activity_counts(user["id"])
    return {
        "success": True,
        "user": _public_user(user),
        "kyc": user_db.list_kyc(user["id"])[:8],
        "documents": user_db.list_documents(user["id"]),
        "eligibility": user_db.latest_eligibility(user["id"]),
        "activity": activity,
        "counts": {
            "search": counts.get("search", 0),
            "chat": counts.get("chat", 0),
            "application": counts.get("application", 0),
            "wizard": counts.get("wizard", 0),
        },
    }


@router.post("/onboarding/complete")
async def complete_onboarding(payload: dict = Depends(require_citizen)):
    user = _current_user(payload)
    updated = user_db.update_user(user["id"], {"onboarding_step": "complete"})
    return {"success": True, "user": _public_user(updated)}

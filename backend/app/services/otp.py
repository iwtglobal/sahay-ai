"""In-app OTP for the POC. SMS is not wired; the code is returned to the client."""

from __future__ import annotations

import hashlib
import hmac
import time
from datetime import datetime, timedelta, timezone

from app.core.config import get_settings
from app.db import users as user_db


def _otp_secret() -> bytes:
    settings = get_settings()
    return (settings.jwt_secret_key or "dev-otp").encode()


def _totp(mobile: str, counter: int) -> str:
    digest = hmac.new(
        _otp_secret(),
        f"{mobile}:{counter}".encode(),
        hashlib.sha256,
    ).digest()
    return f"{int.from_bytes(digest[:4], 'big') % 1_000_000:06d}"


def generate_otp() -> str:
    settings = get_settings()
    step = max(30, settings.otp_ttl_seconds)
    return _totp("", int(time.time()) // step)


def issue_otp(mobile: str) -> tuple[str, str]:
    settings = get_settings()
    step = max(30, settings.otp_ttl_seconds)
    counter = int(time.time()) // step
    otp = _totp(mobile, counter)
    expires = datetime.now(timezone.utc) + timedelta(seconds=step)
    try:
        user_db.save_otp(mobile, otp, expires.isoformat())
    except OSError:
        pass
    return otp, expires.isoformat()


def verify_otp(mobile: str, otp: str) -> bool:
    settings = get_settings()
    step = max(30, settings.otp_ttl_seconds)
    counter = int(time.time()) // step
    submitted = (otp or "").strip()
    if hmac.compare_digest(submitted, _totp(mobile, counter)) or hmac.compare_digest(
        submitted, _totp(mobile, counter - 1)
    ):
        try:
            user_db.delete_otp(mobile)
        except OSError:
            pass
        return True
    record = user_db.get_otp(mobile)
    if not record:
        return False
    expires = datetime.fromisoformat(record["expires_at"])
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if datetime.now(timezone.utc) > expires:
        user_db.delete_otp(mobile)
        return False
    if not hmac.compare_digest(record["otp"], submitted):
        return False
    user_db.delete_otp(mobile)
    return True

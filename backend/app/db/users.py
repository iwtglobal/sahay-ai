"""SQLite store for citizen accounts, KYC, and document uploads."""

from __future__ import annotations

import json
import logging
import re
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.core.config import SERVERLESS_DATA_DIR, get_settings

logger = logging.getLogger(__name__)

_lock = threading.Lock()
_connection: Optional[sqlite3.Connection] = None

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    mobile TEXT NOT NULL UNIQUE,
    full_name TEXT,
    father_name TEXT,
    email TEXT,
    dob TEXT,
    gender TEXT,
    age INTEGER,
    state TEXT,
    district TEXT,
    pincode TEXT,
    occupation TEXT,
    income REAL,
    is_bpl INTEGER DEFAULT 0,
    has_land INTEGER DEFAULT 0,
    caste_category TEXT,
    onboarding_step TEXT DEFAULT 'otp',
    preferred_language TEXT DEFAULT 'en',
    wizard_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS otp_challenges (
    mobile TEXT PRIMARY KEY,
    otp TEXT NOT NULL,
    expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kyc_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    status TEXT NOT NULL,
    masked_id TEXT,
    request_json TEXT,
    response_json TEXT NOT NULL,
    verified_at TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    doc_type TEXT NOT NULL,
    original_name TEXT NOT NULL,
    stored_name TEXT NOT NULL,
    mime_type TEXT,
    size_bytes INTEGER,
    uploaded_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS eligibility_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    profile_json TEXT NOT NULL,
    result_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS activity_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    ref TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
);
"""


_MOBILE_RE = re.compile(r"^[6-9]\d{9}$")


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def normalize_mobile(raw: str) -> Optional[str]:
    digits = re.sub(r"\D", "", raw or "")
    if digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    if _MOBILE_RE.fullmatch(digits):
        return digits
    return None


def upsert_citizen_profile(profile: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Create or update a citizen row from chat/eligibility contact details."""
    mobile = normalize_mobile(str(profile.get("mobile") or ""))
    if not mobile:
        return None
    user = get_user_by_mobile(mobile)
    if not user:
        user = create_user(str(uuid.uuid4()), mobile)
    fields: Dict[str, Any] = {}
    for key in (
        "full_name",
        "age",
        "gender",
        "state",
        "district",
        "occupation",
        "income",
        "is_bpl",
        "has_land",
        "caste_category",
        "preferred_language",
    ):
        value = profile.get(key)
        if value not in (None, ""):
            fields[key] = value
    language = profile.get("language")
    if language and not fields.get("preferred_language"):
        fields["preferred_language"] = language
    if fields:
        user = update_user(user["id"], fields)
    return user


def get_connection() -> sqlite3.Connection:
    global _connection
    if _connection is None:
        settings = get_settings()
        path = Path(settings.user_db_file)
        if str(path).startswith("/tmp/"):
            logger.warning(
                "Citizen SQLite at %s is ephemeral; data may not persist across serverless instances.",
                path,
            )

        def _open_db(db_path: Path) -> sqlite3.Connection:
            db_path.parent.mkdir(parents=True, exist_ok=True)
            return sqlite3.connect(str(db_path), check_same_thread=False)

        try:
            conn = _open_db(path)
        except (OSError, sqlite3.OperationalError):
            path = SERVERLESS_DATA_DIR / "users.db"
            logger.warning("Falling back to ephemeral SQLite at %s", path)
            conn = _open_db(path)
        conn.row_factory = sqlite3.Row
        conn.executescript(SCHEMA)
        _migrate(conn)
        conn.commit()
        _connection = conn
    return _connection


def _migrate(conn: sqlite3.Connection) -> None:
    columns = {row[1] for row in conn.execute("PRAGMA table_info(users)").fetchall()}
    if "preferred_language" not in columns:
        conn.execute("ALTER TABLE users ADD COLUMN preferred_language TEXT DEFAULT 'en'")
    if "wizard_json" not in columns:
        conn.execute("ALTER TABLE users ADD COLUMN wizard_json TEXT")


def _row_to_user(row: sqlite3.Row) -> Dict[str, Any]:
    data = dict(row)
    data["is_bpl"] = bool(data.get("is_bpl"))
    data["has_land"] = bool(data.get("has_land"))
    raw = data.get("wizard_json")
    if raw:
        try:
            data["wizard"] = json.loads(raw)
        except json.JSONDecodeError:
            data["wizard"] = {}
    else:
        data["wizard"] = {}
    return data


def get_user(user_id: str) -> Optional[Dict[str, Any]]:
    with _lock:
        cur = get_connection().execute("SELECT * FROM users WHERE id = ?", (user_id,))
        row = cur.fetchone()
    return _row_to_user(row) if row else None


def get_user_by_mobile(mobile: str) -> Optional[Dict[str, Any]]:
    with _lock:
        cur = get_connection().execute(
            "SELECT * FROM users WHERE mobile = ?", (mobile,)
        )
        row = cur.fetchone()
    return _row_to_user(row) if row else None


def create_user(user_id: str, mobile: str) -> Dict[str, Any]:
    now = _utc_now()
    with _lock:
        get_connection().execute(
            """
            INSERT INTO users (id, mobile, onboarding_step, created_at, updated_at)
            VALUES (?, ?, 'profile', ?, ?)
            """,
            (user_id, mobile, now, now),
        )
        get_connection().commit()
    user = get_user(user_id)
    assert user is not None
    return user


def update_user(user_id: str, fields: Dict[str, Any]) -> Dict[str, Any]:
    allowed = {
        "full_name",
        "father_name",
        "email",
        "dob",
        "gender",
        "age",
        "state",
        "district",
        "pincode",
        "occupation",
        "income",
        "is_bpl",
        "has_land",
        "caste_category",
        "onboarding_step",
        "preferred_language",
        "wizard_json",
    }
    updates = {k: v for k, v in fields.items() if k in allowed and v is not None}
    if "is_bpl" in updates:
        updates["is_bpl"] = 1 if updates["is_bpl"] else 0
    if "has_land" in updates:
        updates["has_land"] = 1 if updates["has_land"] else 0
    if not updates:
        user = get_user(user_id)
        if not user:
            raise KeyError(user_id)
        return user
    updates["updated_at"] = _utc_now()
    assignments = ", ".join(f"{key} = ?" for key in updates)
    values = list(updates.values()) + [user_id]
    with _lock:
        get_connection().execute(
            f"UPDATE users SET {assignments} WHERE id = ?",
            values,
        )
        get_connection().commit()
    user = get_user(user_id)
    if not user:
        raise KeyError(user_id)
    return user


def save_otp(mobile: str, otp: str, expires_at: str) -> None:
    with _lock:
        get_connection().execute(
            """
            INSERT INTO otp_challenges (mobile, otp, expires_at)
            VALUES (?, ?, ?)
            ON CONFLICT(mobile) DO UPDATE SET otp = excluded.otp, expires_at = excluded.expires_at
            """,
            (mobile, otp, expires_at),
        )
        get_connection().commit()


def get_otp(mobile: str) -> Optional[Dict[str, str]]:
    with _lock:
        cur = get_connection().execute(
            "SELECT mobile, otp, expires_at FROM otp_challenges WHERE mobile = ?",
            (mobile,),
        )
        row = cur.fetchone()
    return dict(row) if row else None


def delete_otp(mobile: str) -> None:
    with _lock:
        get_connection().execute("DELETE FROM otp_challenges WHERE mobile = ?", (mobile,))
        get_connection().commit()


def save_kyc(
    user_id: str,
    provider: str,
    status: str,
    masked_id: str,
    request_payload: Dict[str, Any],
    response_payload: Dict[str, Any],
) -> Dict[str, Any]:
    now = _utc_now()
    with _lock:
        cur = get_connection().execute(
            """
            INSERT INTO kyc_records
            (user_id, provider, status, masked_id, request_json, response_json, verified_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                provider,
                status,
                masked_id,
                json.dumps(request_payload),
                json.dumps(response_payload),
                now if status == "verified" else None,
            ),
        )
        get_connection().commit()
        record_id = cur.lastrowid
    return {
        "id": record_id,
        "user_id": user_id,
        "provider": provider,
        "status": status,
        "masked_id": masked_id,
        "response": response_payload,
        "verified_at": now if status == "verified" else None,
    }


def list_kyc(user_id: str) -> List[Dict[str, Any]]:
    with _lock:
        cur = get_connection().execute(
            """
            SELECT id, provider, status, masked_id, response_json, verified_at
            FROM kyc_records WHERE user_id = ? ORDER BY id DESC
            """,
            (user_id,),
        )
        rows = cur.fetchall()
    items = []
    for row in rows:
        item = dict(row)
        item["response"] = json.loads(item.pop("response_json"))
        items.append(item)
    return items


def latest_kyc(user_id: str, provider: str) -> Optional[Dict[str, Any]]:
    with _lock:
        cur = get_connection().execute(
            """
            SELECT id, provider, status, masked_id, response_json, verified_at
            FROM kyc_records
            WHERE user_id = ? AND provider = ?
            ORDER BY id DESC LIMIT 1
            """,
            (user_id, provider),
        )
        row = cur.fetchone()
    if not row:
        return None
    item = dict(row)
    item["response"] = json.loads(item.pop("response_json"))
    return item


def save_document(record: Dict[str, Any]) -> Dict[str, Any]:
    with _lock:
        get_connection().execute(
            """
            INSERT INTO documents
            (id, user_id, doc_type, original_name, stored_name, mime_type, size_bytes, uploaded_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record["id"],
                record["user_id"],
                record["doc_type"],
                record["original_name"],
                record["stored_name"],
                record.get("mime_type"),
                record.get("size_bytes"),
                record["uploaded_at"],
            ),
        )
        get_connection().commit()
    return record


def list_documents(user_id: str) -> List[Dict[str, Any]]:
    with _lock:
        cur = get_connection().execute(
            """
            SELECT id, doc_type, original_name, mime_type, size_bytes, uploaded_at
            FROM documents WHERE user_id = ? ORDER BY uploaded_at DESC
            """,
            (user_id,),
        )
        rows = cur.fetchall()
    return [dict(row) for row in rows]


def save_eligibility_run(
    user_id: str, profile: Dict[str, Any], result: Dict[str, Any]
) -> None:
    with _lock:
        get_connection().execute(
            """
            INSERT INTO eligibility_runs (user_id, profile_json, result_json, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (user_id, json.dumps(profile), json.dumps(result), _utc_now()),
        )
        get_connection().commit()


def latest_eligibility(user_id: str) -> Optional[Dict[str, Any]]:
    with _lock:
        cur = get_connection().execute(
            """
            SELECT profile_json, result_json, created_at
            FROM eligibility_runs WHERE user_id = ? ORDER BY id DESC LIMIT 1
            """,
            (user_id,),
        )
        row = cur.fetchone()
    if not row:
        return None
    return {
        "profile": json.loads(row["profile_json"]),
        "result": json.loads(row["result_json"]),
        "created_at": row["created_at"],
    }


def log_activity(
    user_id: str, kind: str, title: str, detail: str = "", ref: str = ""
) -> Dict[str, Any]:
    now = _utc_now()
    with _lock:
        cur = get_connection().execute(
            """
            INSERT INTO activity_events (user_id, kind, title, detail, ref, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (user_id, kind, title, detail, ref, now),
        )
        get_connection().commit()
        event_id = cur.lastrowid
    return {
        "id": event_id,
        "kind": kind,
        "title": title,
        "detail": detail,
        "ref": ref,
        "created_at": now,
    }


def list_activity(user_id: str, limit: int = 40) -> List[Dict[str, Any]]:
    with _lock:
        cur = get_connection().execute(
            """
            SELECT id, kind, title, detail, ref, created_at
            FROM activity_events WHERE user_id = ?
            ORDER BY id DESC LIMIT ?
            """,
            (user_id, limit),
        )
        rows = cur.fetchall()
    return [dict(row) for row in rows]


def activity_counts(user_id: str) -> Dict[str, int]:
    with _lock:
        cur = get_connection().execute(
            """
            SELECT kind, COUNT(*) as total
            FROM activity_events WHERE user_id = ?
            GROUP BY kind
            """,
            (user_id,),
        )
        rows = cur.fetchall()
    return {row["kind"]: row["total"] for row in rows}

import base64
from datetime import datetime, timezone
import io
import json
import os
from pathlib import Path
import secrets
import sqlite3
import threading
import time
from typing import Dict, List, Optional, Set

from fastapi import APIRouter, Header, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.rate_limit import SlidingWindowRateLimiter

MAX_GROUP_MEMBERS = 20
MAX_RELAY_TTL_SECONDS = 7 * 24 * 3600  # 7 days hard cap
DEFAULT_MAX_RELAY_BLOB_BYTES = 10 * 1024 * 1024  # 10 MB per encrypted blob


def resolve_default_relay_db_path() -> str:
    env_path = os.getenv("RELAY_DB_PATH", "").strip()
    if env_path:
        return env_path
    data_dir = Path("/data")
    if data_dir.exists() and os.access(data_dir, os.W_OK):
        return str(data_dir / "tapaday_relay.db")
    return "/tmp/tapaday_relay.db"


class CreateRelayGroupRequest(BaseModel):
    name: str = Field(default="Trip Capsule", min_length=1, max_length=120)
    ttl_seconds: Optional[int] = Field(default=None, ge=1, le=MAX_RELAY_TTL_SECONDS)
    creator_member_id: Optional[str] = Field(default=None, min_length=1, max_length=128)
    creator_display_name: Optional[str] = Field(default=None, max_length=64)


class JoinRelayGroupRequest(BaseModel):
    member_id: Optional[str] = Field(default=None, min_length=1, max_length=128)
    display_name: str = Field(default="Traveler", min_length=1, max_length=64)


class UploadRelayItemRequest(BaseModel):
    sender_member_id: str = Field(..., min_length=1, max_length=128)
    ciphertext_b64: str = Field(..., min_length=1)
    iv_b64: str = Field(..., min_length=4, max_length=128)
    auth_tag_b64: str = Field(..., min_length=4, max_length=128)
    mime_type: str = Field(default="application/octet-stream", max_length=96)
    recipient_member_ids: Optional[List[str]] = Field(default=None, max_length=MAX_GROUP_MEMBERS)
    ttl_seconds: Optional[int] = Field(default=None, ge=1, le=MAX_RELAY_TTL_SECONDS)


class AckRelayItemRequest(BaseModel):
    member_id: str = Field(..., min_length=1, max_length=128)


def _iso_from_ts(ts: float) -> str:
    return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()


class EphemeralRelayStore:
    """
    Zero-knowledge, SQLite-backed ephemeral store for end-to-end encrypted media blobs.
    Survives container restarts/idle sleeps on Fly/Render while storing ONLY opaque
    ciphertext + IV + auth tag metadata (never keys or plaintext).
    Permanently deletes items immediately once all recipient members ACK or once TTL expires.
    """

    def __init__(self, db_path: Optional[str] = None) -> None:
        self._lock = threading.Lock()
        self._db_path = db_path or resolve_default_relay_db_path()
        self._conn: Optional[sqlite3.Connection] = None
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        if self._conn is not None:
            return self._conn
        if self._db_path != ":memory:":
            parent = Path(self._db_path).parent
            parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(self._db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS relay_groups (
              group_id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              creator_token TEXT NOT NULL,
              expires_at REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS relay_members (
              group_id TEXT NOT NULL,
              member_id TEXT NOT NULL,
              display_name TEXT NOT NULL,
              joined_at REAL NOT NULL,
              PRIMARY KEY (group_id, member_id),
              FOREIGN KEY (group_id) REFERENCES relay_groups(group_id) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS relay_items (
              transfer_id TEXT PRIMARY KEY,
              group_id TEXT NOT NULL,
              sender_member_id TEXT NOT NULL,
              ciphertext BLOB NOT NULL,
              iv_b64 TEXT NOT NULL,
              auth_tag_b64 TEXT NOT NULL,
              mime_type TEXT NOT NULL,
              pending_members_json TEXT NOT NULL,
              acked_members_json TEXT NOT NULL,
              awaiting_recipient_join INTEGER NOT NULL,
              created_at REAL NOT NULL,
              expires_at REAL NOT NULL,
              FOREIGN KEY (group_id) REFERENCES relay_groups(group_id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS idx_relay_items_group ON relay_items(group_id);
            CREATE INDEX IF NOT EXISTS idx_relay_items_exp ON relay_items(expires_at);
            CREATE INDEX IF NOT EXISTS idx_relay_groups_exp ON relay_groups(expires_at);
            """,
        )
        conn.commit()
        self._conn = conn
        return conn

    def _init_db(self) -> None:
        with self._lock:
            self._connect()

    def reconfigure_db_path(self, db_path: str) -> None:
        with self._lock:
            if self._conn is not None:
                self._conn.close()
                self._conn = None
            self._db_path = db_path
            self._connect()

    def clear(self) -> None:
        with self._lock:
            conn = self._connect()
            conn.execute("DELETE FROM relay_items")
            conn.execute("DELETE FROM relay_members")
            conn.execute("DELETE FROM relay_groups")
            conn.commit()

    def purge_expired(self, now: Optional[float] = None) -> int:
        ts = time.time() if now is None else now
        with self._lock:
            conn = self._connect()
            cur_items = conn.execute("DELETE FROM relay_items WHERE expires_at <= ?", (ts,))
            cur_groups = conn.execute("DELETE FROM relay_groups WHERE expires_at <= ?", (ts,))
            conn.commit()
            return int(cur_items.rowcount or 0) + int(cur_groups.rowcount or 0)

    def create_group(
        self,
        name: str,
        ttl_seconds: Optional[int],
        creator_member_id: Optional[str],
        creator_display_name: Optional[str],
    ) -> dict:
        self.purge_expired()
        ttl = min(MAX_RELAY_TTL_SECONDS, max(1, ttl_seconds or MAX_RELAY_TTL_SECONDS))
        now = time.time()
        group_id = secrets.token_urlsafe(12)
        creator_token = secrets.token_urlsafe(24)
        mid = creator_member_id or f"m_{secrets.token_urlsafe(8)}"
        display = (creator_display_name or "Organizer")[:64]
        expires_at = now + ttl

        with self._lock:
            conn = self._connect()
            conn.execute(
                "INSERT INTO relay_groups (group_id, name, creator_token, expires_at) VALUES (?, ?, ?, ?)",
                (group_id, name, creator_token, expires_at),
            )
            conn.execute(
                "INSERT INTO relay_members (group_id, member_id, display_name, joined_at) VALUES (?, ?, ?, ?)",
                (group_id, mid, display, now),
            )
            conn.commit()

        return {
            "group_id": group_id,
            "name": name,
            "creator_member_id": mid,
            "creator_token": creator_token,
            "expires_at": expires_at,
            "expires_at_iso": _iso_from_ts(expires_at),
            "max_members": MAX_GROUP_MEMBERS,
        }

    def join_group(
        self,
        group_id: str,
        member_id: Optional[str],
        display_name: str,
    ) -> dict:
        self.purge_expired()
        now = time.time()
        with self._lock:
            conn = self._connect()
            group = conn.execute(
                "SELECT group_id, name, expires_at FROM relay_groups WHERE group_id = ?",
                (group_id,),
            ).fetchone()
            if group is None:
                raise HTTPException(status_code=404, detail="Relay group not found or expired.")

            mid = member_id or f"m_{secrets.token_urlsafe(8)}"
            members = conn.execute(
                "SELECT member_id FROM relay_members WHERE group_id = ?",
                (group_id,),
            ).fetchall()
            member_ids = {r["member_id"] for r in members}
            if mid not in member_ids and len(member_ids) >= MAX_GROUP_MEMBERS:
                raise HTTPException(
                    status_code=409,
                    detail=f"Group is full (max {MAX_GROUP_MEMBERS} members).",
                )

            conn.execute(
                "INSERT OR REPLACE INTO relay_members (group_id, member_id, display_name, joined_at) VALUES (?, ?, ?, ?)",
                (group_id, mid, display_name[:64], now),
            )
            member_ids.add(mid)

            # Attach any early uploads made before another peer joined so they can be picked up
            early_items = conn.execute(
                """
                SELECT transfer_id, sender_member_id, pending_members_json, acked_members_json
                FROM relay_items
                WHERE group_id = ? AND awaiting_recipient_join = 1
                """,
                (group_id,),
            ).fetchall()
            for row in early_items:
                if mid == row["sender_member_id"]:
                    continue
                acked = set(json.loads(row["acked_members_json"]))
                if mid not in acked:
                    pending = set(json.loads(row["pending_members_json"]))
                    pending.add(mid)
                    conn.execute(
                        "UPDATE relay_items SET pending_members_json = ?, awaiting_recipient_join = 0 WHERE transfer_id = ?",
                        (json.dumps(sorted(pending)), row["transfer_id"]),
                    )

            conn.commit()
            return {
                "group_id": group_id,
                "name": group["name"],
                "member_id": mid,
                "member_count": len(member_ids),
                "max_members": MAX_GROUP_MEMBERS,
                "expires_at": float(group["expires_at"]),
                "expires_at_iso": _iso_from_ts(float(group["expires_at"])),
            }

    def get_group_summary(self, group_id: str) -> dict:
        self.purge_expired()
        with self._lock:
            conn = self._connect()
            group = conn.execute(
                "SELECT group_id, name, expires_at FROM relay_groups WHERE group_id = ?",
                (group_id,),
            ).fetchone()
            if group is None:
                raise HTTPException(status_code=404, detail="Relay group not found or expired.")
            member_rows = conn.execute(
                "SELECT member_id, display_name, joined_at FROM relay_members WHERE group_id = ? ORDER BY joined_at ASC",
                (group_id,),
            ).fetchall()
            pending_count = conn.execute(
                "SELECT COUNT(*) AS cnt FROM relay_items WHERE group_id = ?",
                (group_id,),
            ).fetchone()["cnt"]
            return {
                "group_id": group_id,
                "name": group["name"],
                "member_count": len(member_rows),
                "pending_items": int(pending_count or 0),
                "expires_at": float(group["expires_at"]),
                "expires_at_iso": _iso_from_ts(float(group["expires_at"])),
                "members": [
                    {
                        "member_id": r["member_id"],
                        "display_name": r["display_name"],
                        "joined_at_iso": _iso_from_ts(float(r["joined_at"])),
                    }
                    for r in member_rows
                ],
            }

    def upload_item(
        self,
        group_id: str,
        req: UploadRelayItemRequest,
        max_blob_bytes: int,
    ) -> dict:
        self.purge_expired()
        try:
            ciphertext_bytes = base64.b64decode(req.ciphertext_b64, validate=True)
            base64.b64decode(req.iv_b64, validate=True)
            base64.b64decode(req.auth_tag_b64, validate=True)
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid base64 encrypted payload.") from exc

        if len(ciphertext_bytes) > max_blob_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"Encrypted blob exceeds max size ({max_blob_bytes} bytes).",
            )

        with self._lock:
            conn = self._connect()
            group = conn.execute(
                "SELECT group_id, expires_at FROM relay_groups WHERE group_id = ?",
                (group_id,),
            ).fetchone()
            if group is None:
                raise HTTPException(status_code=404, detail="Relay group not found or expired.")
            members = {
                r["member_id"]
                for r in conn.execute(
                    "SELECT member_id FROM relay_members WHERE group_id = ?",
                    (group_id,),
                ).fetchall()
            }
            if req.sender_member_id not in members:
                raise HTTPException(status_code=403, detail="Sender is not a member of this group.")

            now = time.time()
            item_ttl = min(float(group["expires_at"]) - now, float(req.ttl_seconds or MAX_RELAY_TTL_SECONDS))
            if item_ttl <= 0:
                raise HTTPException(status_code=404, detail="Relay group expired.")

            if req.recipient_member_ids:
                pending: Set[str] = {
                    mid for mid in req.recipient_member_ids
                    if mid in members and mid != req.sender_member_id
                }
                awaiting_join = 0
            else:
                pending = {mid for mid in members if mid != req.sender_member_id}
                awaiting_join = 1 if len(pending) == 0 else 0

            transfer_id = f"tx_{secrets.token_urlsafe(14)}"
            expires_at = now + item_ttl
            conn.execute(
                """
                INSERT INTO relay_items (
                  transfer_id, group_id, sender_member_id, ciphertext, iv_b64, auth_tag_b64,
                  mime_type, pending_members_json, acked_members_json, awaiting_recipient_join,
                  created_at, expires_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    transfer_id,
                    group_id,
                    req.sender_member_id,
                    sqlite3.Binary(ciphertext_bytes),
                    req.iv_b64,
                    req.auth_tag_b64,
                    req.mime_type,
                    json.dumps(sorted(pending)),
                    json.dumps([]),
                    awaiting_join,
                    now,
                    expires_at,
                ),
            )
            conn.commit()

            return {
                "transfer_id": transfer_id,
                "group_id": group_id,
                "size_bytes": len(ciphertext_bytes),
                "pending_member_ids": sorted(pending),
                "expires_at": expires_at,
                "expires_at_iso": _iso_from_ts(expires_at),
            }

    def list_pending(self, group_id: str, member_id: str) -> dict:
        self.purge_expired()
        with self._lock:
            conn = self._connect()
            group = conn.execute(
                "SELECT group_id FROM relay_groups WHERE group_id = ?",
                (group_id,),
            ).fetchone()
            if group is None:
                raise HTTPException(status_code=404, detail="Relay group not found or expired.")
            member = conn.execute(
                "SELECT 1 FROM relay_members WHERE group_id = ? AND member_id = ?",
                (group_id, member_id),
            ).fetchone()
            if member is None:
                raise HTTPException(status_code=403, detail="Member is not registered in this group.")

            rows = conn.execute(
                """
                SELECT transfer_id, group_id, sender_member_id, length(ciphertext) AS size_bytes,
                       iv_b64, auth_tag_b64, mime_type, pending_members_json, created_at, expires_at
                FROM relay_items
                WHERE group_id = ?
                ORDER BY created_at ASC
                """,
                (group_id,),
            ).fetchall()

            items = []
            for row in rows:
                pending = set(json.loads(row["pending_members_json"]))
                if member_id in pending:
                    items.append(
                        {
                            "transfer_id": row["transfer_id"],
                            "group_id": row["group_id"],
                            "sender_member_id": row["sender_member_id"],
                            "mime_type": row["mime_type"],
                            "size_bytes": int(row["size_bytes"]),
                            "iv_b64": row["iv_b64"],
                            "auth_tag_b64": row["auth_tag_b64"],
                            "created_at": float(row["created_at"]),
                            "expires_at": float(row["expires_at"]),
                        }
                    )
            return {"group_id": group_id, "member_id": member_id, "items": items}

    def get_item_for_download(self, transfer_id: str) -> dict:
        self.purge_expired()
        with self._lock:
            conn = self._connect()
            row = conn.execute(
                """
                SELECT transfer_id, group_id, sender_member_id, ciphertext, iv_b64, auth_tag_b64, mime_type
                FROM relay_items
                WHERE transfer_id = ?
                """,
                (transfer_id,),
            ).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Encrypted item not found or already deleted.")
            return {
                "transfer_id": row["transfer_id"],
                "group_id": row["group_id"],
                "sender_member_id": row["sender_member_id"],
                "ciphertext": bytes(row["ciphertext"]),
                "iv_b64": row["iv_b64"],
                "auth_tag_b64": row["auth_tag_b64"],
                "mime_type": row["mime_type"],
            }

    def ack_item(self, transfer_id: str, member_id: str) -> dict:
        self.purge_expired()
        with self._lock:
            conn = self._connect()
            row = conn.execute(
                """
                SELECT transfer_id, group_id, sender_member_id, pending_members_json,
                       acked_members_json, awaiting_recipient_join
                FROM relay_items
                WHERE transfer_id = ?
                """,
                (transfer_id,),
            ).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="Encrypted item not found or already deleted.")

            member = conn.execute(
                "SELECT 1 FROM relay_members WHERE group_id = ? AND member_id = ?",
                (row["group_id"], member_id),
            ).fetchone()
            if member is None:
                raise HTTPException(status_code=403, detail="Member is not registered in this group.")

            pending = set(json.loads(row["pending_members_json"]))
            acked = set(json.loads(row["acked_members_json"]))
            awaiting_join = bool(row["awaiting_recipient_join"])

            pending.discard(member_id)
            acked.add(member_id)
            if member_id != row["sender_member_id"]:
                awaiting_join = False

            remaining = len(pending)
            deleted = False
            if remaining == 0 and not awaiting_join:
                conn.execute("DELETE FROM relay_items WHERE transfer_id = ?", (transfer_id,))
                deleted = True
            else:
                conn.execute(
                    """
                    UPDATE relay_items
                    SET pending_members_json = ?, acked_members_json = ?, awaiting_recipient_join = ?
                    WHERE transfer_id = ?
                    """,
                    (json.dumps(sorted(pending)), json.dumps(sorted(acked)), 1 if awaiting_join else 0, transfer_id),
                )
            conn.commit()

            return {
                "transfer_id": transfer_id,
                "acked_by": member_id,
                "deleted": deleted,
                "remaining_pending": remaining,
            }

    def stats(self) -> dict:
        self.purge_expired()
        with self._lock:
            conn = self._connect()
            active_groups = conn.execute("SELECT COUNT(*) AS cnt FROM relay_groups").fetchone()["cnt"]
            pending_items = conn.execute("SELECT COUNT(*) AS cnt FROM relay_items").fetchone()["cnt"]
            return {
                "active_groups": int(active_groups or 0),
                "pending_items": int(pending_items or 0),
            }


relay_store = EphemeralRelayStore()
relay_rate_limiter = SlidingWindowRateLimiter()
router = APIRouter(prefix="/v1/relay", tags=["relay"])


def _enforce_relay_guard(request: Request, authorization: Optional[str]) -> None:
    expected_token = os.getenv("SCRAPBOOK_API_TOKEN", "").strip()
    if expected_token:
        provided = (authorization or "").replace("Bearer ", "").strip()
        if provided != expected_token:
            raise HTTPException(status_code=401, detail="Invalid or missing service token.")

    forwarded_for = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    client_host = forwarded_for or (request.client.host if request.client else "unknown")
    max_req = int(os.getenv("RELAY_RATE_LIMIT_MAX_REQUESTS", "60"))
    window_sec = float(os.getenv("RELAY_RATE_LIMIT_WINDOW_SEC", "60"))
    allowed, retry_after = relay_rate_limiter.check(f"relay:{client_host}", max_req, window_sec)
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Relay rate limit exceeded. Please wait before retrying.",
            headers={"Retry-After": str(retry_after)},
        )


@router.post("/groups")
def create_relay_group(
    request: Request,
    payload: CreateRelayGroupRequest,
    authorization: Optional[str] = Header(default=None),
):
    _enforce_relay_guard(request, authorization)
    return relay_store.create_group(
        name=payload.name,
        ttl_seconds=payload.ttl_seconds,
        creator_member_id=payload.creator_member_id,
        creator_display_name=payload.creator_display_name,
    )


@router.post("/groups/{group_id}/join")
def join_relay_group(
    request: Request,
    group_id: str,
    payload: JoinRelayGroupRequest,
    authorization: Optional[str] = Header(default=None),
):
    _enforce_relay_guard(request, authorization)
    return relay_store.join_group(
        group_id=group_id,
        member_id=payload.member_id,
        display_name=payload.display_name,
    )


@router.get("/groups/{group_id}")
def get_relay_group(
    request: Request,
    group_id: str,
    authorization: Optional[str] = Header(default=None),
):
    _enforce_relay_guard(request, authorization)
    return relay_store.get_group_summary(group_id=group_id)


@router.post("/groups/{group_id}/upload")
def upload_relay_item(
    request: Request,
    group_id: str,
    payload: UploadRelayItemRequest,
    authorization: Optional[str] = Header(default=None),
):
    _enforce_relay_guard(request, authorization)
    max_blob = int(os.getenv("MAX_RELAY_BLOB_BYTES", str(DEFAULT_MAX_RELAY_BLOB_BYTES)))
    return relay_store.upload_item(group_id=group_id, req=payload, max_blob_bytes=max_blob)


@router.get("/groups/{group_id}/pending")
def list_pending_relay_items(
    request: Request,
    group_id: str,
    member_id: str = Query(..., min_length=1, max_length=128),
    authorization: Optional[str] = Header(default=None),
):
    _enforce_relay_guard(request, authorization)
    return relay_store.list_pending(group_id=group_id, member_id=member_id)


@router.get("/items/{transfer_id}")
def download_relay_item(
    request: Request,
    transfer_id: str,
    authorization: Optional[str] = Header(default=None),
):
    _enforce_relay_guard(request, authorization)
    item = relay_store.get_item_for_download(transfer_id)
    return StreamingResponse(
        io.BytesIO(item["ciphertext"]),
        media_type="application/octet-stream",
        headers={
            "X-Relay-Transfer-Id": item["transfer_id"],
            "X-Relay-Group-Id": item["group_id"],
            "X-Relay-Sender-Member-Id": item["sender_member_id"],
            "X-Relay-IV": item["iv_b64"],
            "X-Relay-Auth-Tag": item["auth_tag_b64"],
            "X-Relay-Mime-Type": item["mime_type"],
        },
    )


@router.post("/items/{transfer_id}/ack")
def ack_relay_item(
    request: Request,
    transfer_id: str,
    payload: AckRelayItemRequest,
    authorization: Optional[str] = Header(default=None),
):
    _enforce_relay_guard(request, authorization)
    return relay_store.ack_item(transfer_id=transfer_id, member_id=payload.member_id)

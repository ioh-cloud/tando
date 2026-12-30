"""Role-Based Access Control (RBAC) & Admin User Management router."""
from __future__ import annotations

import hashlib
import secrets
import time
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

import store
from auth import session_info

router = APIRouter()

Role = Literal["admin", "editor", "viewer"]

ROLE_PERMISSIONS: dict[str, list[str]] = {
    "admin": [
        "observe:read", "ai:read", "ai:query",
        "respond:read", "respond:manage", "runbook:approve",
        "govern:read", "rbac:manage", "users:manage", "api_keys:manage",
    ],
    "editor": [
        "observe:read", "ai:read", "ai:query",
        "respond:read", "respond:manage",
        "govern:read",
    ],
    "viewer": [
        "observe:read", "ai:read", "ai:query",
        "respond:read", "govern:read",
    ],
}

MATRIX = [
    {"area": "Observe", "feature": "APM, Traces, Logs, Metrics, TandoQL, RUM, Containers, Errors", "admin": True, "editor": True, "viewer": True},
    {"area": "AI Insights", "feature": "Insights Feed, GenAI/LLM, Forecasts, Anomaly, RCA, Assistant", "admin": True, "editor": True, "viewer": True},
    {"area": "Respond", "feature": "View Incidents, Monitors, SLOs, Events", "admin": True, "editor": True, "viewer": True},
    {"area": "Respond", "feature": "Create / Edit Monitors, SLOs, Synthetics, Manage Incidents", "admin": True, "editor": True, "viewer": False},
    {"area": "DataOps & SRE", "feature": "Request Runbook Approval", "admin": True, "editor": True, "viewer": False},
    {"area": "Govern", "feature": "View Security Scanner, Audit Trail, Data Usage", "admin": True, "editor": True, "viewer": True},
    {"area": "Admin", "feature": "Manage RBAC Users, Roles & API Keys", "admin": True, "editor": False, "viewer": False},
]


def _ensure_table():
    store.execute("""
        CREATE TABLE IF NOT EXISTS rbac_users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            display_name TEXT NOT NULL DEFAULT '',
            role TEXT NOT NULL DEFAULT 'viewer',
            password_hash TEXT NOT NULL,
            enabled INTEGER NOT NULL DEFAULT 1,
            created_at REAL NOT NULL,
            updated_at REAL NOT NULL
        )
    """)


def _hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000).hex()
    return f"pbkdf2_sha256${salt}${dk}"


def _require_admin(request: Request) -> str:
    username, role = session_info(request)
    if role != "admin":
        raise HTTPException(403, "Admin role is required")
    return username


class UserCreate(BaseModel):
    username: str = Field(min_length=2, max_length=120)
    display_name: str = Field(default="", max_length=160)
    role: Role = "viewer"
    password: str = Field(min_length=8, max_length=256)


class RoleUpdate(BaseModel):
    role: Role


@router.get("/me")
def rbac_me(request: Request):
    """Return the signed-in user's role and effective permissions."""
    username, role = session_info(request)
    return {
        "username": username,
        "role": role,
        "permissions": ROLE_PERMISSIONS.get(role, ROLE_PERMISSIONS["viewer"]),
    }


@router.get("/matrix")
def rbac_matrix():
    """Return the platform role permission matrix."""
    return {"roles": ["admin", "editor", "viewer"], "matrix": MATRIX}


@router.get("/users")
def list_users(request: Request):
    """List managed RBAC accounts (admin only; password hashes never returned)."""
    _require_admin(request)
    _ensure_table()
    rows = store.rows(
        "SELECT id, username, display_name, role, enabled, created_at, updated_at FROM rbac_users ORDER BY id"
    )
    return {"users": rows}


@router.post("/users")
def create_user(body: UserCreate, request: Request):
    """Create a managed RBAC user with PBKDF2-SHA256 hashed password (admin only)."""
    actor = _require_admin(request)
    _ensure_table()
    uname = body.username.strip().lower()
    if store.one("SELECT id FROM rbac_users WHERE username = ?", (uname,)):
        raise HTTPException(409, "Username already exists")
    now = time.time()
    uid = store.execute(
        """INSERT INTO rbac_users (username, display_name, role, password_hash, enabled, created_at, updated_at)
           VALUES (?, ?, ?, ?, 1, ?, ?)""",
        (uname, body.display_name.strip() or uname, body.role, _hash_password(body.password), now, now),
    )
    store.add_event(
        source="rbac",
        type="user_created",
        title=f"User created: {uname} ({body.role})",
        severity="info",
        service="tando",
        message=f"Created by {actor}",
        data={"user_id": uid, "role": body.role},
    )
    return store.one(
        "SELECT id, username, display_name, role, enabled, created_at, updated_at FROM rbac_users WHERE id = ?",
        (uid,),
    )


@router.patch("/users/{user_id}")
def update_user_role(user_id: int, body: RoleUpdate, request: Request):
    """Update a managed user's role (admin only)."""
    actor = _require_admin(request)
    _ensure_table()
    existing = store.one("SELECT id, username FROM rbac_users WHERE id = ?", (user_id,))
    if not existing:
        raise HTTPException(404, "User not found")
    store.execute("UPDATE rbac_users SET role = ?, updated_at = ? WHERE id = ?", (body.role, time.time(), user_id))
    store.add_event(
        source="rbac",
        type="role_updated",
        title=f"Role updated: {existing['username']} -> {body.role}",
        severity="info",
        service="tando",
        message=f"Updated by {actor}",
        data={"user_id": user_id, "role": body.role},
    )
    return store.one(
        "SELECT id, username, display_name, role, enabled, created_at, updated_at FROM rbac_users WHERE id = ?",
        (user_id,),
    )


@router.delete("/users/{user_id}")
def delete_user(user_id: int, request: Request):
    """Delete a managed RBAC user (admin only)."""
    actor = _require_admin(request)
    _ensure_table()
    existing = store.one("SELECT id, username FROM rbac_users WHERE id = ?", (user_id,))
    if not existing:
        raise HTTPException(404, "User not found")
    store.execute("DELETE FROM rbac_users WHERE id = ?", (user_id,))
    store.add_event(
        source="rbac",
        type="user_deleted",
        title=f"User deleted: {existing['username']}",
        severity="warning",
        service="tando",
        message=f"Deleted by {actor}",
        data={"user_id": user_id},
    )
    return {"ok": True}

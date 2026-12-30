"""Session, rate-limit, OIDC-state, and evaluator-lock backends.

Supports two backends controlled by ``TANDO_SESSION_BACKEND``:
- ``memory`` (default): in-process dicts for single-worker compatibility & offline tests.
- ``redis``: shared store for multi-worker deployments; session tokens are SHA-256 hashed
  before storage so plaintext tokens are never persisted in Redis.
"""
from __future__ import annotations

import hashlib
import json
import time
from collections import defaultdict
from typing import Any


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


class RedisSessionStore:
    """Redis-backed session, rate-limit, OIDC state, and distributed lock store."""

    def __init__(self, client: Any, prefix: str = "tando:"):
        self.client = client
        self.prefix = prefix if prefix.endswith(":") else f"{prefix}:"

    def _session_key(self, token: str) -> str:
        return f"{self.prefix}session:{hash_token(token)}"

    def _attempts_key(self, address: str) -> str:
        return f"{self.prefix}login_attempts:{address}"

    def _oidc_key(self, state: str) -> str:
        return f"{self.prefix}oidc_state:{hash_token(state)}"

    def _lock_key(self, name: str) -> str:
        return f"{self.prefix}lock:{name}"

    def get_session(self, token: str) -> dict | None:
        raw = self.client.get(self._session_key(token))
        if not raw:
            return None
        if isinstance(raw, bytes):
            raw = raw.decode("utf-8")
        try:
            data = json.loads(raw)
        except ValueError:
            self.delete_session(token)
            return None
        if data.get("exp", 0) <= time.time():
            self.delete_session(token)
            return None
        return data

    def set_session(self, token: str, payload: dict, ttl_seconds: int) -> None:
        data = dict(payload)
        data.setdefault("exp", time.time() + ttl_seconds)
        self.client.set(self._session_key(token), json.dumps(data), ex=max(1, int(ttl_seconds)))

    def delete_session(self, token: str) -> None:
        self.client.delete(self._session_key(token))

    def record_login_attempt(self, address: str, window_seconds: int = 300, max_attempts: int = 10) -> bool:
        """Increment attempt counter and return True if allowed, False if rate-limited."""
        key = self._attempts_key(address)
        count = int(self.client.incr(key))
        if count == 1:
            self.client.expire(key, window_seconds)
        return count <= max_attempts

    def save_oidc_state(self, state: str, payload: dict, ttl_seconds: int = 600) -> None:
        self.client.set(self._oidc_key(state), json.dumps(payload), ex=max(1, int(ttl_seconds)))

    def pop_oidc_state(self, state: str) -> dict | None:
        key = self._oidc_key(state)
        raw = self.client.get(key)
        self.client.delete(key)
        if not raw:
            return None
        if isinstance(raw, bytes):
            raw = raw.decode("utf-8")
        try:
            return json.loads(raw)
        except ValueError:
            return None

    def acquire_lock(self, name: str, owner: str, ttl_seconds: int = 55) -> bool:
        return bool(self.client.set(self._lock_key(name), owner, nx=True, ex=max(1, int(ttl_seconds))))

    def release_lock(self, name: str, owner: str) -> None:
        key = self._lock_key(name)
        current = self.client.get(key)
        if isinstance(current, bytes):
            current = current.decode("utf-8")
        if current == owner:
            self.client.delete(key)


class MemorySessionStore:
    """In-process fallback sharing the exact dict/defaultdict structures used by auth.py."""

    def __init__(self, sessions: dict | None = None, attempts: dict | None = None):
        self.sessions = sessions if sessions is not None else {}
        self.attempts = attempts if attempts is not None else defaultdict(list)
        self.oidc_states: dict[str, tuple[dict, float]] = {}
        self.locks: dict[str, tuple[str, float]] = {}

    def get_session(self, token: str) -> dict | None:
        entry = self.sessions.get(token)
        if not entry:
            return None
        if isinstance(entry, dict):
            if entry.get("exp", 0) <= time.time():
                self.sessions.pop(token, None)
                return None
            return entry
        # Legacy tuple format: (username, exp[, role])
        if entry[1] <= time.time():
            self.sessions.pop(token, None)
            return None
        return {
            "username": entry[0],
            "exp": entry[1],
            "role": entry[2] if len(entry) > 2 else "admin",
        }

    def set_session(self, token: str, payload: dict, ttl_seconds: int) -> None:
        exp = float(payload.get("exp", time.time() + ttl_seconds))
        self.sessions[token] = (payload["username"], exp, payload.get("role", "admin"))

    def delete_session(self, token: str) -> None:
        self.sessions.pop(token, None)

    def record_login_attempt(self, address: str, window_seconds: int = 300, max_attempts: int = 10) -> bool:
        now = time.time()
        for key in list(self.attempts):
            self.attempts[key] = [stamp for stamp in self.attempts[key] if stamp > now - window_seconds]
            if not self.attempts[key]:
                del self.attempts[key]
        if len(self.attempts[address]) >= max_attempts:
            return False
        self.attempts[address].append(now)
        return True

    def save_oidc_state(self, state: str, payload: dict, ttl_seconds: int = 600) -> None:
        self.oidc_states[hash_token(state)] = (dict(payload), time.time() + ttl_seconds)

    def pop_oidc_state(self, state: str) -> dict | None:
        entry = self.oidc_states.pop(hash_token(state), None)
        if not entry or entry[1] <= time.time():
            return None
        return entry[0]

    def acquire_lock(self, name: str, owner: str, ttl_seconds: int = 55) -> bool:
        now = time.time()
        current = self.locks.get(name)
        if current and current[1] > now and current[0] != owner:
            return False
        self.locks[name] = (owner, now + ttl_seconds)
        return True

    def release_lock(self, name: str, owner: str) -> None:
        current = self.locks.get(name)
        if current and current[0] == owner:
            self.locks.pop(name, None)


def build_redis_client(redis_url: str) -> Any:
    import redis  # optional dependency until TANDO_SESSION_BACKEND=redis

    return redis.Redis.from_url(redis_url, decode_responses=True, socket_connect_timeout=5, socket_timeout=5)

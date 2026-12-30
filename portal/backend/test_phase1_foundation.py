"""Offline unit tests for Phase 1 foundation: session store, Redis adapter, SQL schema."""
from __future__ import annotations

import sqlite3
import tempfile
import unittest
from pathlib import Path

from session_store import MemorySessionStore, RedisSessionStore, hash_token
from scripts.migrate_sqlite_to_pg import migrate


class FakeRedis:
    """Minimal in-memory Redis subset for offline tests."""

    def __init__(self):
        self.data: dict[str, str] = {}
        self.ttls: dict[str, int] = {}

    def get(self, key: str):
        return self.data.get(key)

    def set(self, key: str, value: str, nx: bool = False, ex: int | None = None):
        if nx and key in self.data:
            return False
        self.data[key] = value
        if ex is not None:
            self.ttls[key] = ex
        return True

    def delete(self, key: str):
        self.data.pop(key, None)
        self.ttls.pop(key, None)

    def incr(self, key: str):
        val = int(self.data.get(key, "0")) + 1
        self.data[key] = str(val)
        return val

    def expire(self, key: str, seconds: int):
        self.ttls[key] = seconds
        return True


class Phase1FoundationTests(unittest.TestCase):
    def test_redis_session_hashes_token_and_roundtrips(self):
        fake = FakeRedis()
        store = RedisSessionStore(fake, prefix="tando:")
        raw_token = "super-secret-session-token"
        store.set_session(raw_token, {"username": "ops", "role": "admin", "workspace_id": 1}, ttl_seconds=3600)

        # Plaintext token must never appear in Redis keys or values
        self.assertTrue(all(raw_token not in k for k in fake.data))
        expected_key = f"tando:session:{hash_token(raw_token)}"
        self.assertIn(expected_key, fake.data)
        self.assertEqual(fake.ttls[expected_key], 3600)

        session = store.get_session(raw_token)
        self.assertEqual(session["username"], "ops")
        self.assertEqual(session["role"], "admin")
        self.assertEqual(session["workspace_id"], 1)

        store.delete_session(raw_token)
        self.assertIsNone(store.get_session(raw_token))

    def test_redis_rate_limit_and_lock(self):
        fake = FakeRedis()
        store = RedisSessionStore(fake, prefix="tando:")
        for _ in range(10):
            self.assertTrue(store.record_login_attempt("10.0.0.1", window_seconds=300, max_attempts=10))
        self.assertFalse(store.record_login_attempt("10.0.0.1", window_seconds=300, max_attempts=10))

        self.assertTrue(store.acquire_lock("evaluator", "worker-1", ttl_seconds=55))
        self.assertFalse(store.acquire_lock("evaluator", "worker-2", ttl_seconds=55))
        store.release_lock("evaluator", "worker-2")  # wrong owner cannot release
        self.assertFalse(store.acquire_lock("evaluator", "worker-2", ttl_seconds=55))
        store.release_lock("evaluator", "worker-1")
        self.assertTrue(store.acquire_lock("evaluator", "worker-2", ttl_seconds=55))

    def test_redis_oidc_state_single_use(self):
        store = RedisSessionStore(FakeRedis(), prefix="tando:")
        store.save_oidc_state("state-abc", {"verifier": "pkce-123"}, ttl_seconds=600)
        popped = store.pop_oidc_state("state-abc")
        self.assertEqual(popped, {"verifier": "pkce-123"})
        self.assertIsNone(store.pop_oidc_state("state-abc"))

    def test_memory_session_store_legacy_tuple_compat(self):
        sessions = {}
        store = MemorySessionStore(sessions=sessions)
        store.set_session("tok1", {"username": "viewer", "role": "viewer"}, ttl_seconds=300)
        self.assertIsInstance(sessions["tok1"], tuple)
        info = store.get_session("tok1")
        self.assertEqual(info["username"], "viewer")
        self.assertEqual(info["role"], "viewer")
        store.delete_session("tok1")
        self.assertNotIn("tok1", sessions)

    def test_postgres_schema_contains_required_tables(self):
        sql = (Path(__file__).resolve().parent / "migrations" / "001_initial_postgres.sql").read_text()
        for table in [
            "workspaces",
            "users",
            "workspace_members",
            "ingest_api_keys",
            "monitors",
            "incidents",
            "events",
            "slos",
            "synthetics",
            "synthetic_results",
            "insights",
            "audit",
        ]:
            self.assertIn(f"CREATE TABLE IF NOT EXISTS {table}", sql)

    def test_sqlite_to_pg_dry_run_is_read_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            db_path = Path(tmp) / "tando.db"
            conn = sqlite3.connect(db_path)
            conn.execute("CREATE TABLE monitors (id INTEGER PRIMARY KEY, name TEXT)")
            conn.execute("INSERT INTO monitors (name) VALUES ('m1'), ('m2')")
            conn.commit()
            conn.close()
            report = migrate(db_path, "", "default", execute=False)
            self.assertEqual(report["mode"], "dry-run")
            self.assertEqual(report["source_counts"]["monitors"], 2)


if __name__ == "__main__":
    unittest.main()

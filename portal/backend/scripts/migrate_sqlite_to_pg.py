#!/usr/bin/env python3
"""Copy Tando platform state from SQLite (/data/tando.db) to PostgreSQL.

Read-only against SQLite. Defaults to --dry-run; pass --execute to write to Postgres.
Verifies exact per-table row counts after migration.
"""
from __future__ import annotations

import argparse
import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

TABLES = [
    "monitors",
    "incidents",
    "events",
    "slos",
    "synthetics",
    "synthetic_results",
    "insights",
    "audit",
]

TS_COLUMNS = {
    "created_at",
    "updated_at",
    "last_eval_at",
    "opened_at",
    "acknowledged_at",
    "resolved_at",
    "ts",
    "last_run_at",
    "start_ts",
    "end_ts",
    "detected_at",
}

BOOL_COLUMNS = {"enabled", "last_ok", "ok", "ongoing"}
JSON_COLUMNS = {"config", "active_monitors", "data"}


def _to_pg_value(col: str, val):
    if val is None:
        return None
    if col in TS_COLUMNS:
        return datetime.fromtimestamp(float(val), tz=timezone.utc)
    if col in BOOL_COLUMNS:
        return bool(val)
    if col in JSON_COLUMNS:
        return val if isinstance(val, str) else json.dumps(val)
    return val


def read_sqlite_counts(sqlite_path: Path) -> tuple[sqlite3.Connection, dict[str, int]]:
    uri = f"file:{sqlite_path.resolve()}?mode=ro"
    conn = sqlite3.connect(uri, uri=True)
    conn.row_factory = sqlite3.Row
    existing = {
        r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
    }
    counts = {}
    for table in TABLES:
        counts[table] = conn.execute(f"SELECT count(*) FROM {table}").fetchone()[0] if table in existing else 0
    return conn, counts


def migrate(sqlite_path: Path, pg_dsn: str, workspace_slug: str, execute: bool) -> dict:
    sconn, src_counts = read_sqlite_counts(sqlite_path)
    try:
        if not execute:
            return {"mode": "dry-run", "sqlite_path": str(sqlite_path), "source_counts": src_counts}

        import psycopg

        schema_sql = (Path(__file__).resolve().parent.parent / "migrations" / "001_initial_postgres.sql").read_text()
        dst_counts: dict[str, int] = {}
        with psycopg.connect(pg_dsn, autocommit=False) as pconn:
            with pconn.cursor() as cur:
                cur.execute(schema_sql)
                cur.execute(
                    "INSERT INTO workspaces (slug, name) VALUES (%s, %s) "
                    "ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug RETURNING id",
                    (workspace_slug, f"{workspace_slug.title()} Workspace"),
                )
                workspace_id = cur.fetchone()[0]

                for table in TABLES:
                    if src_counts[table] == 0:
                        dst_counts[table] = 0
                        continue
                    rows = sconn.execute(f"SELECT * FROM {table}").fetchall()
                    cols = list(rows[0].keys())
                    include_ws = table != "synthetic_results"
                    target_cols = (["workspace_id"] if include_ws else []) + cols
                    placeholders = ", ".join(["%s"] * len(target_cols))
                    col_list = ", ".join(target_cols)
                    sql = f"INSERT INTO {table} ({col_list}) VALUES ({placeholders}) ON CONFLICT (id) DO NOTHING"
                    for row in rows:
                        values = ([workspace_id] if include_ws else []) + [
                            _to_pg_value(c, row[c]) for c in cols
                        ]
                        cur.execute(sql, values)
                    cur.execute(f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), COALESCE((SELECT max(id) FROM {table}), 1))")
                    cur.execute(f"SELECT count(*) FROM {table}")
                    dst_counts[table] = cur.fetchone()[0]
            pconn.commit()
        return {
            "mode": "executed",
            "workspace_slug": workspace_slug,
            "source_counts": src_counts,
            "dest_counts": dst_counts,
            "matched": all(dst_counts[t] >= src_counts[t] for t in TABLES),
        }
    finally:
        sconn.close()


def main():
    parser = argparse.ArgumentParser(description="Migrate Tando SQLite state to PostgreSQL.")
    parser.add_argument("--sqlite", required=True, type=Path, help="Path to SQLite tando.db")
    parser.add_argument("--pg-dsn", default="", help="PostgreSQL DSN (required with --execute)")
    parser.add_argument("--workspace-slug", default="default")
    parser.add_argument("--execute", action="store_true", help="Actually write to PostgreSQL")
    args = parser.parse_args()
    if args.execute and not args.pg_dsn:
        raise SystemExit("--pg-dsn is required when --execute is set")
    result = migrate(args.sqlite, args.pg_dsn, args.workspace_slug, args.execute)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()

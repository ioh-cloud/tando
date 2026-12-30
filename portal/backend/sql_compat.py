"""Lightweight SQL translation helper for dual-backend SQLite -> PostgreSQL support.

Converts positional ``?`` placeholders outside single-quoted string literals to ``%s``
so existing store.py queries can execute against psycopg without rewriting every callsite.
"""
from __future__ import annotations


def qmark_to_pyformat(sql: str) -> str:
    """Convert SQLite '?' placeholders to psycopg '%s' while ignoring quoted strings."""
    out: list[str] = []
    in_single = False
    i = 0
    length = len(sql)
    while i < length:
        ch = sql[i]
        if ch == "'":
            out.append(ch)
            if in_single and i + 1 < length and sql[i + 1] == "'":
                out.append("'")
                i += 2
                continue
            in_single = not in_single
        elif ch == "?" and not in_single:
            out.append("%s")
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def is_postgres_backend(backend: str) -> bool:
    return (backend or "").strip().lower() == "postgres"

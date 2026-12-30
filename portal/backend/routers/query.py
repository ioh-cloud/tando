"""Unified TandoQL query router (DQL-lite over ClickHouse traces, logs, metrics)."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from config import get_settings
from db import ro_rows
from masking import mask
from tandoql import FIELD_MAPS, compile_tandoql

router = APIRouter()

SIGNAL_TABLE = {
    "traces": ("otel.otel_traces", "Timestamp", "Timestamp, TraceId, SpanId, ServiceName, SpanName, StatusCode, round(Duration / 1e6, 2) AS duration_ms"),
    "logs": ("otel.otel_logs", "Timestamp", "Timestamp, TraceId, SeverityText, ResourceAttributes['service.name'] AS service, Body"),
    "metrics": ("otel.otel_metrics_gauge", "TimeUnix", "TimeUnix, MetricName, ResourceAttributes['service.name'] AS service, Value"),
}


class TandoQLRequest(BaseModel):
    query: str = Field(default="", max_length=2000)
    signal: str = Field(default="logs", max_length=32)
    hours: int = Field(default=1, ge=1, le=720)
    limit: int = Field(default=100, ge=1, le=500)


@router.get("/fields")
def list_fields():
    """Return allowed TandoQL field aliases per signal for UI autocomplete."""
    return {sig: sorted(fields.keys()) for sig, fields in FIELD_MAPS.items()}


@router.post("/compile")
def compile_query(req: TandoQLRequest):
    """Compile TandoQL to parameterized ClickHouse WHERE SQL without executing."""
    try:
        compiled = compile_tandoql(req.query, req.signal)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {
        "signal": compiled.signal,
        "where_sql": compiled.where_sql,
        "params": compiled.params,
        "clauses": compiled.clauses,
    }


@router.post("/execute")
def execute_query(req: TandoQLRequest):
    """Execute a compiled TandoQL query read-only against ClickHouse."""
    try:
        compiled = compile_tandoql(req.query, req.signal)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc

    table, ts_col, select_cols = SIGNAL_TABLE[compiled.signal]
    sql = f"""
        SELECT {select_cols}
        FROM {table}
        WHERE {ts_col} >= now() - INTERVAL {req.hours} HOUR
          AND ({compiled.where_sql})
        ORDER BY {ts_col} DESC
        LIMIT {req.limit}
    """
    rows = ro_rows(sql, compiled.params)
    if get_settings().mask_sensitive_data:
        rows = [
            {k: (mask(v) if isinstance(v, str) else v) for k, v in r.items()}
            for r in rows
        ]
    return {
        "signal": compiled.signal,
        "where_sql": compiled.where_sql,
        "count": len(rows),
        "rows": rows,
    }

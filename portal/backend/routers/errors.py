"""Unified Error Tracking Inbox router (groups trace & log errors into issues)."""
from __future__ import annotations

from fastapi import APIRouter, Query
from config import get_settings
from db import ro_rows
from masking import mask

router = APIRouter()


@router.get("/groups")
def error_groups(
    hours: int = Query(default=24, ge=1, le=720),
    service: str = Query(default=""),
    limit: int = Query(default=50, ge=1, le=200),
):
    """Group error spans and error logs by service + signature with first/last seen and sample trace."""
    trace_svc = "AND ServiceName = {svc:String}" if service else ""
    log_svc = "AND ResourceAttributes['service.name'] = {svc:String}" if service else ""

    trace_sql = f"""
        SELECT
            'trace' AS source,
            ServiceName AS service,
            SpanName AS signature,
            count() AS events,
            min(Timestamp) AS first_seen,
            max(Timestamp) AS last_seen,
            any(TraceId) AS sample_trace_id
        FROM otel.otel_traces
        WHERE Timestamp >= now() - INTERVAL {hours} HOUR
          AND StatusCode = 'STATUS_CODE_ERROR'
          {trace_svc}
        GROUP BY ServiceName, SpanName
        ORDER BY events DESC
        LIMIT {limit}
    """

    log_sql = f"""
        SELECT
            'log' AS source,
            ResourceAttributes['service.name'] AS service,
            substring(Body, 1, 140) AS signature,
            count() AS events,
            min(Timestamp) AS first_seen,
            max(Timestamp) AS last_seen,
            any(TraceId) AS sample_trace_id
        FROM otel.otel_logs
        WHERE Timestamp >= now() - INTERVAL {hours} HOUR
          AND SeverityText = 'ERROR'
          {log_svc}
        GROUP BY service, signature
        ORDER BY events DESC
        LIMIT {limit}
    """

    params = {"svc": service}
    groups = ro_rows(trace_sql, params) + ro_rows(log_sql, params)
    groups.sort(key=lambda g: int(g.get("events") or 0), reverse=True)
    groups = groups[:limit]

    if get_settings().mask_sensitive_data:
        for g in groups:
            if isinstance(g.get("signature"), str):
                g["signature"] = mask(g["signature"])
    total_events = sum(int(g.get("events") or 0) for g in groups)
    services = sorted({str(g.get("service") or "unknown") for g in groups})
    return {
        "window_hours": hours,
        "service_filter": service or "all",
        "totals": {
            "groups": len(groups),
            "events": total_events,
            "services": len(services),
        },
        "services": services,
        "groups": groups,
    }

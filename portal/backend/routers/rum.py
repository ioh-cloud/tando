"""Lightweight Browser RUM & Core Web Vitals ingestion and analytics router.

Uses an in-memory bounded ring buffer (plus optional persistence in later releases)
so live deployments immediately accept Web Vitals (LCP, INP, CLS, TTFB) and JS errors
from Tando, Lontara, Ranu, and ClaimCare without requiring schema migrations.
"""
from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from typing import Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from config import get_settings
from masking import mask

router = APIRouter()

_MAX_EVENTS = 5000
_lock = threading.Lock()
_events: deque[dict] = deque(maxlen=_MAX_EVENTS)


class RumEvent(BaseModel):
    app: str = Field(default="tando-web", max_length=120)
    event_type: Literal["pageview", "vital", "error"] = "vital"
    path: str = Field(default="/", max_length=300)
    metric: str = Field(default="", max_length=32)      # LCP, INP, CLS, TTFB
    value: float = Field(default=0.0, ge=0)
    message: str = Field(default="", max_length=500)
    trace_id: str = Field(default="", max_length=64)
    user_agent: str = Field(default="", max_length=256)


def _p75(values: list[float]) -> float | None:
    if not values:
        return None
    s = sorted(values)
    idx = min(len(s) - 1, int(0.75 * len(s)))
    return round(s[idx], 3)


def _vital_status(metric: str, val: float | None) -> str:
    if val is None:
        return "no_data"
    limits = {
        "LCP": (2500.0, 4000.0),
        "INP": (200.0, 500.0),
        "CLS": (0.1, 0.25),
        "TTFB": (800.0, 1800.0),
    }
    good, poor = limits.get(metric, (1000.0, 3000.0))
    if val <= good:
        return "ok"
    if val <= poor:
        return "warning"
    return "critical"


@router.post("/collect")
def collect_rum(event: RumEvent):
    """Public browser beacon endpoint for Core Web Vitals, pageviews, and JS errors."""
    msg = mask(event.message) if get_settings().mask_sensitive_data else event.message
    rec = {
        "ts": time.time(),
        "app": event.app[:120],
        "event_type": event.event_type,
        "path": event.path[:300],
        "metric": event.metric.upper()[:32],
        "value": float(event.value),
        "message": msg[:500],
        "trace_id": event.trace_id[:64],
    }
    with _lock:
        _events.append(rec)
    return {"ok": True}


@router.get("/summary")
def rum_summary(
    hours: int = Query(default=24, ge=1, le=168),
    app: str = Query(default=""),
):
    """Return Core Web Vitals p75, page views, top pages, and recent JS errors."""
    cutoff = time.time() - hours * 3600
    with _lock:
        items = [e for e in _events if e["ts"] >= cutoff and (not app or e["app"] == app)]

    vitals: dict[str, list[float]] = defaultdict(list)
    pages: dict[str, int] = defaultdict(int)
    apps: set[str] = set()
    errors: list[dict] = []
    pageviews = 0

    for e in items:
        apps.add(e["app"])
        if e["event_type"] == "pageview":
            pageviews += 1
            pages[e["path"]] += 1
        elif e["event_type"] == "vital" and e["metric"]:
            vitals[e["metric"]].append(e["value"])
        elif e["event_type"] == "error":
            errors.append(e)

    cwv = {}
    for m in ("LCP", "INP", "CLS", "TTFB"):
        val = _p75(vitals.get(m, []))
        cwv[m] = {"p75": val, "status": _vital_status(m, val), "samples": len(vitals.get(m, []))}

    top_pages = sorted(
        [{"path": k, "views": v} for k, v in pages.items()],
        key=lambda x: x["views"],
        reverse=True,
    )[:10]

    return {
        "window_hours": hours,
        "app_filter": app or "all",
        "apps": sorted(apps),
        "totals": {
            "events": len(items),
            "pageviews": pageviews,
            "errors": len(errors),
        },
        "web_vitals": cwv,
        "top_pages": top_pages,
        "recent_errors": list(reversed(errors[-20:])),
    }

"""Data Observability (Airflow & Ranu) + Human-in-the-Loop SRE Runbooks router."""
from __future__ import annotations

import threading
import time
from collections import deque
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

import store
from auth import session_info
from config import get_settings
from masking import mask

router = APIRouter()

_lock = threading.Lock()
_runs: deque[dict] = deque(maxlen=1000)

RUNBOOKS = [
    {
        "id": "high-error-rate",
        "title_en": "High Service Error Rate Triage",
        "title_id": "Triase Tingkat Error Layanan Tinggi",
        "trigger": "Error rate > 5% for 5m (or 1h burn > 14.4x)",
        "risk": "low",
        "steps": [
            "Inspect Error Tracking Inbox for top failing signatures",
            "Check recent deployment events in Events stream",
            "Correlate failing sample trace_id across downstream services",
            "Rollback latest release if regression started post-deploy",
        ],
    },
    {
        "id": "latency-spike",
        "title_en": "Latency Spike & Saturation Investigation",
        "title_id": "Investigasi Lonjakan Latensi & Saturasi",
        "trigger": "p95 latency > 2x baseline for 10m",
        "risk": "low",
        "steps": [
            "Run TandoQL: duration>=500 on affected service",
            "Check host CPU/memory and container gauge metrics",
            "Inspect slow DB/RPC spans in Trace Waterfall",
        ],
    },
    {
        "id": "pipeline-stale",
        "title_en": "Data Pipeline Freshness / Failure Recovery",
        "title_id": "Pemulihan Freshness / Kegagalan Pipeline Data",
        "trigger": "Airflow / Ranu dataset misses freshness SLA",
        "risk": "medium",
        "steps": [
            "Verify upstream source availability and schema drift",
            "Inspect failed task logs in Airflow / Ranu",
            "Trigger targeted backfill after human approval",
        ],
    },
    {
        "id": "llm-cost-spike",
        "title_en": "GenAI / LLM Token & Cost Anomaly Response",
        "title_id": "Respons Anomali Token & Biaya GenAI / LLM",
        "trigger": "Estimated daily token cost > 2x 7-day average",
        "risk": "medium",
        "steps": [
            "Open GenAI / LLM view to identify top-spending service/model",
            "Check for retry loops or oversized RAG prompt payloads",
            "Switch non-critical workloads to lower-cost model tier",
        ],
    },
]


class PipelineHeartbeat(BaseModel):
    pipeline: str = Field(min_length=1, max_length=200)
    source_system: Literal["airflow", "ranu", "dbt", "spark", "other"] = "airflow"
    dataset: str = Field(default="", max_length=200)
    upstream: str = Field(default="", max_length=200)
    status: Literal["success", "failed", "running", "delayed"] = "success"
    rows_processed: int = Field(default=0, ge=0)
    duration_seconds: float = Field(default=0.0, ge=0)
    freshness_sla_minutes: int = Field(default=60, ge=1, le=10080)
    message: str = Field(default="", max_length=400)


@router.post("/heartbeat")
def record_heartbeat(hb: PipelineHeartbeat):
    """Record a data pipeline run / freshness heartbeat (authenticated)."""
    msg = mask(hb.message) if get_settings().mask_sensitive_data else hb.message
    rec = {
        "ts": time.time(),
        "pipeline": hb.pipeline,
        "source_system": hb.source_system,
        "dataset": hb.dataset,
        "upstream": hb.upstream,
        "status": hb.status,
        "rows_processed": hb.rows_processed,
        "duration_seconds": round(hb.duration_seconds, 2),
        "freshness_sla_minutes": hb.freshness_sla_minutes,
        "message": msg,
    }
    with _lock:
        _runs.append(rec)
    store.add_event(
        source=hb.source_system,
        type="data_pipeline",
        title=f"{hb.pipeline}: {hb.status}",
        severity="critical" if hb.status == "failed" else ("warning" if hb.status == "delayed" else "info"),
        service=hb.source_system,
        message=msg or f"rows={hb.rows_processed}, dataset={hb.dataset}",
        data={"dataset": hb.dataset, "upstream": hb.upstream, "rows": hb.rows_processed},
    )
    return {"ok": True}


@router.get("/summary")
def dataops_summary():
    """Return latest status per pipeline, freshness health, and lineage edges."""
    now = time.time()
    latest: dict[str, dict] = {}
    with _lock:
        for r in _runs:
            latest[r["pipeline"]] = r

    pipelines = []
    lineage = []
    ok_count = 0
    bad_count = 0
    for p in sorted(latest.values(), key=lambda x: x["ts"], reverse=True):
        age_min = (now - p["ts"]) / 60.0
        stale = age_min > p["freshness_sla_minutes"]
        health = "failed" if p["status"] == "failed" else ("stale" if stale or p["status"] == "delayed" else "ok")
        if health == "ok":
            ok_count += 1
        else:
            bad_count += 1
        pipelines.append({**p, "age_minutes": round(age_min, 1), "health": health})
        if p["upstream"] and p["dataset"]:
            lineage.append({"source": p["upstream"], "target": p["dataset"], "pipeline": p["pipeline"], "system": p["source_system"]})

    return {
        "totals": {
            "pipelines": len(pipelines),
            "healthy": ok_count,
            "attention": bad_count,
            "runbooks": len(RUNBOOKS),
        },
        "pipelines": pipelines,
        "lineage": lineage,
        "runbooks": RUNBOOKS,
    }


@router.post("/runbooks/{runbook_id}/request-approval")
def request_runbook_approval(runbook_id: str, request: Request):
    """Create an audited human-in-the-loop approval event for an SRE runbook."""
    rb = next((r for r in RUNBOOKS if r["id"] == runbook_id), None)
    if not rb:
        raise HTTPException(404, "Runbook not found")
    username, role = session_info(request)
    event_id = store.add_event(
        source="sre-runbook",
        type="approval_requested",
        title=f"Runbook approval requested: {rb['title_en']}",
        severity="warning" if rb["risk"] == "medium" else "info",
        service="tando",
        message=f"Requested by {username} ({role}). Human approval required before any remediation action.",
        data={"runbook_id": rb["id"], "risk": rb["risk"], "requested_by": username},
    )
    return {"ok": True, "event_id": event_id, "runbook_id": rb["id"], "status": "pending_approval"}

"""LLM & Agentic AI observability router (OTel gen_ai.* semantic conventions)."""
from __future__ import annotations

from fastapi import APIRouter, Query

from db import ro_rows
from genai_obs import DEFAULT_MODEL_PRICING, summarize_genai_spans

router = APIRouter()


@router.get("/pricing")
def get_pricing():
    """Return USD per 1M token pricing table used for cost estimation."""
    return {
        model: {"input_per_1m_usd": rates[0], "output_per_1m_usd": rates[1]}
        for model, rates in DEFAULT_MODEL_PRICING.items()
    }


@router.get("/summary")
def genai_summary(
    hours: int = Query(default=24, ge=1, le=720),
    service: str = Query(default=""),
):
    """Aggregate gen_ai.* spans across Lontara/ClaimCare/Hermes AI workloads."""
    svc_filter = "AND ServiceName = {svc:String}" if service else ""
    sql = f"""
        SELECT
            ServiceName AS service,
            StatusCode,
            round(Duration / 1e6, 2) AS duration_ms,
            SpanAttributes
        FROM otel.otel_traces
        WHERE Timestamp >= now() - INTERVAL {hours} HOUR
          AND (
              mapContains(SpanAttributes, 'gen_ai.request.model')
              OR mapContains(SpanAttributes, 'gen_ai.system')
          )
          {svc_filter}
        ORDER BY Timestamp DESC
        LIMIT 5000
    """
    rows = ro_rows(sql, {"svc": service})
    result = summarize_genai_spans(rows)
    result["window_hours"] = hours
    result["service_filter"] = service or "all"
    return result

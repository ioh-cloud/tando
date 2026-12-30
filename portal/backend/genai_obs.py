"""LLM & Agentic AI observability helpers aligned with OpenTelemetry gen_ai.* conventions.

Extracts model/provider/token/error metadata from OTel span attributes and estimates
USD cost per model so Tando can monitor Lontara, ClaimCare, and Hermes AI workloads.
"""
from __future__ import annotations

from collections import defaultdict

# Approximate USD per 1,000,000 tokens (input, output). Override via custom pricing map.
DEFAULT_MODEL_PRICING: dict[str, tuple[float, float]] = {
    "gemini-2.5-flash": (0.15, 0.60),
    "gemini-2.5-pro": (1.25, 10.00),
    "gemini-2.0-flash": (0.10, 0.40),
    "claude-3-5-sonnet": (3.00, 15.00),
    "claude-3-5-haiku": (0.80, 4.00),
    "gpt-4o": (2.50, 10.00),
    "gpt-4o-mini": (0.15, 0.60),
}


def _to_int(val: object) -> int:
    try:
        return max(0, int(float(val or 0)))
    except (TypeError, ValueError):
        return 0


def estimate_cost_usd(
    model: str,
    input_tokens: int,
    output_tokens: int,
    pricing: dict[str, tuple[float, float]] | None = None,
) -> float:
    table = pricing or DEFAULT_MODEL_PRICING
    key = (model or "").lower()
    in_price, out_price = 0.0, 0.0
    for name, rates in table.items():
        if name in key:
            in_price, out_price = rates
            break
    return round((input_tokens / 1_000_000.0) * in_price + (output_tokens / 1_000_000.0) * out_price, 6)


def summarize_genai_spans(spans: list[dict], pricing: dict[str, tuple[float, float]] | None = None) -> dict:
    """Aggregate gen_ai.* span records by (service, model)."""
    buckets: dict[tuple[str, str], dict] = defaultdict(
        lambda: {
            "service": "",
            "provider": "",
            "model": "",
            "calls": 0,
            "errors": 0,
            "input_tokens": 0,
            "output_tokens": 0,
            "total_duration_ms": 0.0,
            "estimated_cost_usd": 0.0,
        }
    )

    for span in spans:
        attrs = span.get("attrs") or span.get("SpanAttributes") or {}
        service = str(span.get("service") or span.get("ServiceName") or "unknown")
        model = str(attrs.get("gen_ai.request.model") or attrs.get("gen_ai.response.model") or "unknown")
        provider = str(attrs.get("gen_ai.system") or "unknown")
        in_tok = _to_int(attrs.get("gen_ai.usage.input_tokens"))
        out_tok = _to_int(attrs.get("gen_ai.usage.output_tokens"))
        dur_ms = float(span.get("duration_ms") or 0.0)
        is_err = str(span.get("StatusCode") or span.get("status") or "").upper() == "STATUS_CODE_ERROR"

        b = buckets[(service, model)]
        b["service"] = service
        b["provider"] = provider
        b["model"] = model
        b["calls"] += 1
        b["errors"] += 1 if is_err else 0
        b["input_tokens"] += in_tok
        b["output_tokens"] += out_tok
        b["total_duration_ms"] += dur_ms
        b["estimated_cost_usd"] += estimate_cost_usd(model, in_tok, out_tok, pricing)

    breakdown = []
    total_cost = 0.0
    total_calls = 0
    total_errors = 0
    total_tokens = 0
    for b in buckets.values():
        avg_ms = round(b["total_duration_ms"] / b["calls"], 2) if b["calls"] else 0.0
        cost = round(b["estimated_cost_usd"], 6)
        breakdown.append(
            {
                "service": b["service"],
                "provider": b["provider"],
                "model": b["model"],
                "calls": b["calls"],
                "errors": b["errors"],
                "error_rate_pct": round((b["errors"] / b["calls"]) * 100, 2) if b["calls"] else 0.0,
                "input_tokens": b["input_tokens"],
                "output_tokens": b["output_tokens"],
                "avg_duration_ms": avg_ms,
                "estimated_cost_usd": cost,
            }
        )
        total_cost += cost
        total_calls += b["calls"]
        total_errors += b["errors"]
        total_tokens += b["input_tokens"] + b["output_tokens"]

    breakdown.sort(key=lambda x: x["estimated_cost_usd"], reverse=True)
    return {
        "totals": {
            "calls": total_calls,
            "errors": total_errors,
            "total_tokens": total_tokens,
            "estimated_cost_usd": round(total_cost, 6),
        },
        "breakdown": breakdown,
    }

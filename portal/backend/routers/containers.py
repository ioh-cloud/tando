"""Container observability & zero-touch service topology router."""
from __future__ import annotations

from fastapi import APIRouter, Query
from db import ro_rows

router = APIRouter()


@router.get("/summary")
def container_summary(hours: int = Query(default=6, ge=1, le=168)):
    """Return discovered container/infra metrics and live cross-service topology edges."""
    metrics_sql = f"""
        SELECT
            MetricName,
            count() AS samples,
            round(avg(Value), 3) AS avg_val,
            round(max(Value), 3) AS max_val
        FROM (
            SELECT MetricName, Value FROM otel.otel_metrics_gauge
            WHERE TimeUnix >= now() - INTERVAL {hours} HOUR
              AND match(lower(MetricName), '^(container|k8s|docker|system\\.cpu|system\\.memory|node_cpu|node_memory|node_load)')
            UNION ALL
            SELECT MetricName, Value FROM otel.otel_metrics_sum
            WHERE TimeUnix >= now() - INTERVAL {hours} HOUR
              AND match(lower(MetricName), '^(container|k8s|docker|system\\.cpu|system\\.memory|node_cpu|node_memory|node_load)')
        )
        GROUP BY MetricName
        ORDER BY samples DESC
        LIMIT 25
    """
    metrics = ro_rows(metrics_sql)

    edges_sql = f"""
        SELECT
            parent.ServiceName AS source,
            child.ServiceName AS target,
            count() AS calls,
            countIf(child.StatusCode = 'STATUS_CODE_ERROR') AS errors,
            round(avg(child.Duration) / 1e6, 2) AS avg_ms
        FROM otel.otel_traces AS child
        INNER JOIN otel.otel_traces AS parent
            ON child.TraceId = parent.TraceId
           AND child.ParentSpanId = parent.SpanId
        WHERE child.Timestamp >= now() - INTERVAL {hours} HOUR
          AND parent.Timestamp >= now() - INTERVAL {hours} HOUR
          AND child.ServiceName != parent.ServiceName
        GROUP BY source, target
        ORDER BY calls DESC
        LIMIT 50
    """
    edges = ro_rows(edges_sql)

    services = sorted({str(e["source"]) for e in edges} | {str(e["target"]) for e in edges})
    return {
        "window_hours": hours,
        "totals": {
            "services": len(services),
            "edges": len(edges),
            "container_metrics": len(metrics),
        },
        "services": services,
        "topology_edges": edges,
        "metrics": metrics,
        "ebpf_ready": True,
    }

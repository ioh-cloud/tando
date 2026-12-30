"""TandoQL (DQL-lite) — safe, unified query language compiling to parameterized ClickHouse SQL.

Supports concise expressions across ``traces``, ``logs``, and ``metrics``:
    service:payment-service level:ERROR duration>500 "gateway timeout"
    service!=load-generator status=STATUS_CODE_ERROR
    metric:http_server_duration value>=1.5

Security guarantees:
- Every field is validated against an explicit per-signal allowlist.
- Every value is emitted as a ClickHouse named parameter ({pN:Type}), never interpolated.
- ``AND`` keywords are optional (space-separated terms are ANDed).
"""
from __future__ import annotations

import re
from dataclasses import dataclass

# Per-signal allowlist: alias -> (ClickHouse expression, param_type)
FIELD_MAPS: dict[str, dict[str, tuple[str, str]]] = {
    "traces": {
        "service": ("ServiceName", "String"),
        "span": ("SpanName", "String"),
        "operation": ("SpanName", "String"),
        "trace_id": ("TraceId", "String"),
        "status": ("StatusCode", "String"),
        "kind": ("SpanKind", "String"),
        "duration": ("(Duration / 1000000.0)", "Float64"),  # ms
        "duration_ms": ("(Duration / 1000000.0)", "Float64"),
        "env": ("ResourceAttributes['deployment.environment']", "String"),
        "workspace": ("ResourceAttributes['tando.workspace']", "String"),
    },
    "logs": {
        "service": ("ResourceAttributes['service.name']", "String"),
        "level": ("SeverityText", "String"),
        "severity": ("SeverityText", "String"),
        "trace_id": ("TraceId", "String"),
        "body": ("Body", "String"),
        "env": ("ResourceAttributes['deployment.environment']", "String"),
        "workspace": ("ResourceAttributes['tando.workspace']", "String"),
    },
    "metrics": {
        "service": ("ResourceAttributes['service.name']", "String"),
        "metric": ("MetricName", "String"),
        "name": ("MetricName", "String"),
        "value": ("Value", "Float64"),
        "env": ("ResourceAttributes['deployment.environment']", "String"),
        "workspace": ("ResourceAttributes['tando.workspace']", "String"),
    },
}

DEFAULT_TEXT_FIELD = {
    "traces": ("SpanName", "String"),
    "logs": ("Body", "String"),
    "metrics": ("MetricName", "String"),
}

_TOKEN_RE = re.compile(
    r'(?P<field>[a-zA-Z_][a-zA-Z0-9_]*)\s*(?P<op>!=|>=|<=|>|<|=|:)\s*(?P<qval>"[^"]*"|\'[^\']*\'|[^\s]+)'
    r'|(?P<phrase>"[^"]*"|\'[^\']*\')'
    r'|(?P<word>[^\s]+)'
)

_SQL_OP = {
    ":": "=",
    "=": "=",
    "!=": "!=",
    ">": ">",
    "<": "<",
    ">=": ">=",
    "<=": "<=",
}


@dataclass
class CompiledQuery:
    signal: str
    where_sql: str
    params: dict[str, object]
    clauses: int


def _strip_quotes(raw: str) -> str:
    if len(raw) >= 2 and raw[0] == raw[-1] and raw[0] in {'"', "'"}:
        return raw[1:-1]
    return raw


def compile_tandoql(query: str, signal: str = "logs") -> CompiledQuery:
    """Compile a TandoQL string into a safe ClickHouse WHERE clause + params dict."""
    sig = (signal or "").strip().lower()
    if sig not in FIELD_MAPS:
        raise ValueError(f"Unsupported signal '{signal}'. Choose one of: {', '.join(FIELD_MAPS)}")

    field_map = FIELD_MAPS[sig]
    default_expr, _ = DEFAULT_TEXT_FIELD[sig]
    clauses: list[str] = []
    params: dict[str, object] = {}

    def add_param(value: object, ptype: str) -> str:
        key = f"p{len(params)}"
        params[key] = value
        return f"{{{key}:{ptype}}}"

    for match in _TOKEN_RE.finditer(query or ""):
        field = match.group("field")
        if field is not None:
            alias = field.lower()
            if alias not in field_map:
                raise ValueError(f"Field '{field}' is not allowed for signal '{sig}'")
            expr, ptype = field_map[alias]
            op = match.group("op")
            raw_val = _strip_quotes(match.group("qval"))

            if ptype == "Float64":
                try:
                    num_val = float(raw_val)
                except ValueError as exc:
                    raise ValueError(f"Numeric value required for '{field}', got '{raw_val}'") from exc
                placeholder = add_param(num_val, "Float64")
                clauses.append(f"{expr} {_SQL_OP[op]} {placeholder}")
            else:
                if op in {">", "<", ">=", "<="}:
                    raise ValueError(f"Operator '{op}' is not valid for text field '{field}'")
                placeholder = add_param(raw_val, "String")
                if "*" in raw_val and op in {":", "="}:
                    like_val = raw_val.replace("*", "%")
                    params[f"p{len(params) - 1}"] = like_val
                    clauses.append(f"ilike({expr}, {placeholder})")
                else:
                    clauses.append(f"{expr} {_SQL_OP[op]} {placeholder}")
            continue

        phrase = match.group("phrase")
        word = match.group("word")
        if word and word.upper() == "AND":
            continue
        text = _strip_quotes(phrase if phrase is not None else word)
        if not text:
            continue
        placeholder = add_param(text, "String")
        clauses.append(f"positionCaseInsensitive({default_expr}, {placeholder}) > 0")

    where_sql = " AND ".join(clauses) if clauses else "1 = 1"
    return CompiledQuery(signal=sig, where_sql=where_sql, params=params, clauses=len(clauses))

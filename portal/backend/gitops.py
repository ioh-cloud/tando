"""Monitor & SLO-as-Code (GitOps) validation, export, and diff planning."""
from __future__ import annotations

from dataclasses import dataclass

VALID_COMPARATORS = {">", ">=", "<", "<=", "==", "!="}
VALID_SEVERITIES = {"critical", "high", "medium", "low"}
VALID_SLIS = {"availability", "latency"}


def validate_monitor_spec(spec: dict) -> list[str]:
    errors: list[str] = []
    if not spec.get("name"):
        errors.append("monitor.name is required")
    if not spec.get("kind"):
        errors.append("monitor.kind is required")
    if spec.get("comparator", ">") not in VALID_COMPARATORS:
        errors.append(f"invalid comparator '{spec.get('comparator')}'")
    if spec.get("severity", "high") not in VALID_SEVERITIES:
        errors.append(f"invalid severity '{spec.get('severity')}'")
    try:
        float(spec["threshold"])
    except (KeyError, TypeError, ValueError):
        errors.append("monitor.threshold must be numeric")
    return errors


def validate_slo_spec(spec: dict) -> list[str]:
    errors: list[str] = []
    if not spec.get("name"):
        errors.append("slo.name is required")
    if not spec.get("service"):
        errors.append("slo.service is required")
    sli = spec.get("sli", "availability")
    if sli not in VALID_SLIS:
        errors.append(f"invalid sli '{sli}' (expected availability or latency)")
    try:
        target = float(spec["target"])
        if not (0 < target <= 100):
            errors.append("slo.target must be in (0, 100]")
    except (KeyError, TypeError, ValueError):
        errors.append("slo.target must be numeric")
    try:
        days = int(spec.get("window_days", 7))
        if days < 1 or days > 90:
            errors.append("slo.window_days must be between 1 and 90")
    except (TypeError, ValueError):
        errors.append("slo.window_days must be an integer")
    return errors


@dataclass
class SyncPlan:
    create: list[dict]
    update: list[dict]
    unchanged: list[str]


def plan_sync(desired: list[dict], existing: list[dict], compare_keys: tuple[str, ...]) -> SyncPlan:
    """Compute idempotent create/update/unchanged plan keyed by ``name``."""
    by_name = {item["name"]: item for item in existing if item.get("name")}
    create: list[dict] = []
    update: list[dict] = []
    unchanged: list[str] = []

    for spec in desired:
        name = spec["name"]
        current = by_name.get(name)
        if current is None:
            create.append(spec)
            continue
        changed = any(spec.get(k) != current.get(k) for k in compare_keys if k in spec)
        if changed:
            update.append(spec)
        else:
            unchanged.append(name)

    return SyncPlan(create=create, update=update, unchanged=unchanged)

"""Google SRE Workbook multi-window, multi-burn-rate SLO alerting engine.

Evaluates error-budget burn rate across paired long/short windows to reduce false pages:
- Critical page: 1h > 14.4x AND 5m > 14.4x  (2% budget consumed in 1 hour)
- High page:     6h > 6.0x  AND 30m > 6.0x  (5% budget consumed in 6 hours)
- Medium ticket: 3d > 1.0x  AND 6h > 1.0x   (10% budget consumed in 3 days)
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class BurnWindowRule:
    name: str
    severity: str
    action: str          # "page" | "ticket"
    long_window: str     # e.g. "1h", "6h", "3d"
    short_window: str    # e.g. "5m", "30m", "6h"
    threshold: float     # burn-rate multiplier


SRE_DEFAULT_RULES: tuple[BurnWindowRule, ...] = (
    BurnWindowRule("fast-burn-critical", "critical", "page", "1h", "5m", 14.4),
    BurnWindowRule("fast-burn-high", "high", "page", "6h", "30m", 6.0),
    BurnWindowRule("slow-burn-ticket", "medium", "ticket", "3d", "6h", 1.0),
)


def compute_burn_rate(error_ratio: float, slo_target: float) -> float:
    """Compute burn rate = observed error ratio / error budget ratio.

    ``slo_target`` is expressed as a fraction in (0, 1), e.g. 0.999 for 99.9%.
    """
    if not (0.0 < slo_target < 1.0):
        raise ValueError("slo_target must be strictly between 0 and 1 (e.g. 0.999)")
    budget = 1.0 - slo_target
    return max(0.0, float(error_ratio)) / budget


def evaluate_multi_window_burn(
    window_error_ratios: dict[str, float],
    slo_target: float,
    rules: tuple[BurnWindowRule, ...] = SRE_DEFAULT_RULES,
) -> dict:
    """Evaluate all paired burn-rate rules and return the highest active alert state."""
    burn_rates: dict[str, float] = {}
    for win, ratio in window_error_ratios.items():
        burn_rates[win] = round(compute_burn_rate(ratio, slo_target), 2)

    triggered = []
    for rule in rules:
        long_br = burn_rates.get(rule.long_window)
        short_br = burn_rates.get(rule.short_window)
        if long_br is None or short_br is None:
            continue
        if long_br > rule.threshold and short_br > rule.threshold:
            triggered.append(
                {
                    "rule": rule.name,
                    "severity": rule.severity,
                    "action": rule.action,
                    "threshold": rule.threshold,
                    "long_window": rule.long_window,
                    "long_burn_rate": long_br,
                    "short_window": rule.short_window,
                    "short_burn_rate": short_br,
                }
            )

    if not triggered:
        return {
            "status": "ok",
            "severity": "ok",
            "action": "none",
            "slo_target": slo_target,
            "burn_rates": burn_rates,
            "triggered": [],
        }

    top = triggered[0]
    return {
        "status": "firing",
        "severity": top["severity"],
        "action": top["action"],
        "slo_target": slo_target,
        "burn_rates": burn_rates,
        "triggered": triggered,
    }

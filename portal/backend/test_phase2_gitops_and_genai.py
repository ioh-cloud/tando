"""Offline unit tests for GitOps Monitor/SLO-as-Code and OTel gen_ai.* LLM observability."""
from __future__ import annotations

import unittest

from genai_obs import estimate_cost_usd, summarize_genai_spans
from gitops import plan_sync, validate_monitor_spec, validate_slo_spec


class GitOpsTests(unittest.TestCase):
    def test_validate_monitor_spec(self):
        self.assertEqual(
            validate_monitor_spec({"name": "err-rate", "kind": "error_rate", "comparator": ">", "threshold": 5}),
            [],
        )
        errs = validate_monitor_spec({"name": "", "comparator": "INVALID", "threshold": "bad"})
        self.assertEqual(len(errs), 4)

    def test_validate_slo_spec(self):
        self.assertEqual(
            validate_slo_spec({"name": "checkout", "service": "order", "sli": "availability", "target": 99.9, "window_days": 30}),
            [],
        )
        errs = validate_slo_spec({"name": "x", "service": "order", "sli": "unknown", "target": 120, "window_days": 0})
        self.assertEqual(len(errs), 3)

    def test_plan_sync_is_idempotent(self):
        existing = [
            {"name": "m1", "threshold": 5.0, "severity": "high"},
            {"name": "m2", "threshold": 10.0, "severity": "high"},
        ]
        desired = [
            {"name": "m1", "threshold": 5.0, "severity": "high"},
            {"name": "m2", "threshold": 2.0, "severity": "critical"},
            {"name": "m3", "threshold": 1.0, "severity": "medium"},
        ]
        plan = plan_sync(desired, existing, ("threshold", "severity"))
        self.assertEqual(plan.unchanged, ["m1"])
        self.assertEqual([u["name"] for u in plan.update], ["m2"])
        self.assertEqual([c["name"] for c in plan.create], ["m3"])


class GenAiObservabilityTests(unittest.TestCase):
    def test_estimate_cost_usd(self):
        # gemini-2.5-flash: $0.15 / 1M in, $0.60 / 1M out
        cost = estimate_cost_usd("gemini-2.5-flash-001", 1_000_000, 500_000)
        self.assertAlmostEqual(cost, 0.45, places=6)

    def test_summarize_genai_spans(self):
        spans = [
            {
                "ServiceName": "lontara-ai-engine",
                "StatusCode": "STATUS_CODE_OK",
                "duration_ms": 420.0,
                "SpanAttributes": {
                    "gen_ai.system": "google",
                    "gen_ai.request.model": "gemini-2.5-flash",
                    "gen_ai.usage.input_tokens": "10000",
                    "gen_ai.usage.output_tokens": "2000",
                },
            },
            {
                "ServiceName": "lontara-ai-engine",
                "StatusCode": "STATUS_CODE_ERROR",
                "duration_ms": 1580.0,
                "SpanAttributes": {
                    "gen_ai.system": "google",
                    "gen_ai.request.model": "gemini-2.5-flash",
                    "gen_ai.usage.input_tokens": "5000",
                    "gen_ai.usage.output_tokens": "0",
                },
            },
        ]
        summary = summarize_genai_spans(spans)
        self.assertEqual(summary["totals"]["calls"], 2)
        self.assertEqual(summary["totals"]["errors"], 1)
        self.assertEqual(summary["totals"]["total_tokens"], 17000)
        row = summary["breakdown"][0]
        self.assertEqual(row["error_rate_pct"], 50.0)
        self.assertEqual(row["avg_duration_ms"], 1000.0)
        self.assertGreater(row["estimated_cost_usd"], 0)


if __name__ == "__main__":
    unittest.main()

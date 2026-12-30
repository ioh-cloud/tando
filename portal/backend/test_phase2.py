"""Offline unit tests for Phase 2: TandoQL parser/compiler and Google SRE SLO burn-rate engine."""
from __future__ import annotations

import unittest

from slo_burn import compute_burn_rate, evaluate_multi_window_burn
from tandoql import compile_tandoql


class TandoQLTests(unittest.TestCase):
    def test_traces_query_compiles_parameterized(self):
        c = compile_tandoql('service:payment-service duration>=500 "gateway timeout"', signal="traces")
        self.assertEqual(c.signal, "traces")
        self.assertEqual(c.clauses, 3)
        self.assertIn("ServiceName = {p0:String}", c.where_sql)
        self.assertIn("(Duration / 1000000.0) >= {p1:Float64}", c.where_sql)
        self.assertIn("positionCaseInsensitive(SpanName, {p2:String}) > 0", c.where_sql)
        self.assertEqual(c.params, {"p0": "payment-service", "p1": 500.0, "p2": "gateway timeout"})

    def test_logs_wildcard_uses_ilike(self):
        c = compile_tandoql("service:order-* level:ERROR AND timeout", signal="logs")
        self.assertIn("ilike(ResourceAttributes['service.name'], {p0:String})", c.where_sql)
        self.assertEqual(c.params["p0"], "order-%")
        self.assertEqual(c.params["p1"], "ERROR")
        self.assertEqual(c.params["p2"], "timeout")

    def test_rejects_disallowed_fields_and_sql_injection(self):
        with self.assertRaises(ValueError):
            compile_tandoql("secret_col:abc", signal="logs")
        # Injection payload is safely bound as a parameter, never spliced into SQL
        c = compile_tandoql("service:'foo' OR 1=1--", signal="traces")
        self.assertNotIn("OR 1=1", c.where_sql)
        self.assertEqual(c.params["p0"], "foo")

    def test_rejects_non_numeric_for_float_field(self):
        with self.assertRaises(ValueError):
            compile_tandoql("duration>fast", signal="traces")

    def test_empty_query_returns_match_all(self):
        c = compile_tandoql("   ", signal="metrics")
        self.assertEqual(c.where_sql, "1 = 1")
        self.assertEqual(c.clauses, 0)


class SloBurnTests(unittest.TestCase):
    def test_compute_burn_rate(self):
        # 99.9% SLO -> 0.1% budget; 1.44% error ratio -> 14.4x burn rate
        self.assertAlmostEqual(compute_burn_rate(0.0144, 0.999), 14.4, places=2)
        with self.assertRaises(ValueError):
            compute_burn_rate(0.01, 1.0)

    def test_critical_fast_burn_fires_only_when_both_windows_breach(self):
        # 1h breaches (20x) but 5m already recovered (0.5x) -> NO critical page
        res_recovering = evaluate_multi_window_burn(
            {"1h": 0.02, "5m": 0.0005, "6h": 0.001, "30m": 0.001, "3d": 0.0005},
            slo_target=0.999,
        )
        self.assertEqual(res_recovering["status"], "ok")

        # Both 1h and 5m breach > 14.4x -> critical page
        res_firing = evaluate_multi_window_burn(
            {"1h": 0.02, "5m": 0.03, "6h": 0.002, "30m": 0.002, "3d": 0.001},
            slo_target=0.999,
        )
        self.assertEqual(res_firing["status"], "firing")
        self.assertEqual(res_firing["severity"], "critical")
        self.assertEqual(res_firing["action"], "page")

    def test_slow_burn_creates_ticket_not_page(self):
        res = evaluate_multi_window_burn(
            {"1h": 0.001, "5m": 0.001, "6h": 0.0015, "30m": 0.001, "3d": 0.0012},
            slo_target=0.999,
        )
        self.assertEqual(res["status"], "firing")
        self.assertEqual(res["severity"], "medium")
        self.assertEqual(res["action"], "ticket")


if __name__ == "__main__":
    unittest.main()

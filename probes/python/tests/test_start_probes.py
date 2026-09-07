import unittest
from unittest import mock

from start_probes import (
    HEALTH_V1,
    READINESS_V1,
    health_handler,
    readiness_handler,
    wait_for_dependencies,
)


class TestHealthHandler(unittest.TestCase):
    def test_returns_200_shape(self):
        handler = health_handler("cleanhouse")
        body, status = handler()
        self.assertEqual(status, 200)
        self.assertTrue(body["ok"])
        self.assertEqual(body["service"], "cleanhouse")
        self.assertEqual(body["contract"], HEALTH_V1)
        self.assertIsInstance(body["uptime_seconds"], int)


class TestReadinessHandler(unittest.TestCase):
    def test_fails_closed_on_false_check(self):
        rd = readiness_handler("vxrunner", lambda: {"capsules": False})
        rd.refresh()
        body, status = rd.handler()
        self.assertEqual(status, 503)
        self.assertFalse(body["ready"])
        self.assertEqual(body["contract"], READINESS_V1)

    def test_returns_200_when_all_ready(self):
        rd = readiness_handler("vvault", lambda: {"body_db": True, "door": True})
        rd.refresh()
        body, status = rd.handler()
        self.assertEqual(status, 200)
        self.assertTrue(body["ready"])

    def test_fails_closed_empty_checks(self):
        rd = readiness_handler("chatty", lambda: {})
        rd.refresh()
        body, status = rd.handler()
        self.assertEqual(status, 503)
        self.assertFalse(body["ready"])

    def test_never_reports_ready_before_first_refresh(self):
        rd = readiness_handler("chatty", lambda: {"db": True})
        body, status = rd.handler()
        self.assertEqual(status, 503)
        self.assertFalse(body["ready"])

    def test_never_true_before_init(self):
        # Product says init not done -> never ready.
        rd = readiness_handler("chatty", lambda: {"init": False})
        rd.refresh()
        body, status = rd.handler()
        self.assertEqual(status, 503)
        self.assertFalse(body["ready"])

    def test_refresh_propagates_read_checks_error(self):
        def boom():
            raise RuntimeError("db down")

        rd = readiness_handler("chatty", boom)
        with self.assertRaises(RuntimeError):
            rd.refresh()
        body, status = rd.handler()
        self.assertEqual(status, 503)
        self.assertFalse(body["ready"])

    def test_fails_closed_on_stale_lease_after_init(self):
        rd = readiness_handler("chatty", lambda: {"db": True}, lease_seconds=30)
        with mock.patch("start_probes.readiness.time.time", return_value=1000.0):
            rd.refresh()
            body, status = rd.handler()
        self.assertEqual(status, 200)
        self.assertTrue(body["ready"])

        with mock.patch("start_probes.readiness.time.time", return_value=1000.0 + 31):
            body, status = rd.handler()
        self.assertEqual(status, 503)
        self.assertFalse(body["ready"])

    def test_rejects_bad_lease(self):
        with self.assertRaises(ValueError):
            readiness_handler("chatty", lambda: {}, lease_seconds=0)


class TestWaitForDependencies(unittest.TestCase):
    def test_ready_when_all_pass(self):
        result = wait_for_dependencies(
            [("a", lambda: True), ("b", lambda: True)], timeout_ms=1000, interval_ms=10
        )
        self.assertTrue(result["ready"])
        self.assertEqual(result["unready"], [])

    def test_unready_when_one_fails(self):
        result = wait_for_dependencies(
            [("a", lambda: True), ("b", lambda: False)], timeout_ms=200, interval_ms=10
        )
        self.assertFalse(result["ready"])
        self.assertIn("b", result["unready"])

    def test_reports_failures_on_throw(self):
        def boom():
            raise RuntimeError("x")

        result = wait_for_dependencies(
            [("a", boom)], timeout_ms=200, interval_ms=10
        )
        self.assertFalse(result["ready"])
        self.assertIn("a", result["failures"])


if __name__ == "__main__":
    unittest.main()

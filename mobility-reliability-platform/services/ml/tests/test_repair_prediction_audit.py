import importlib.util
import sys
import unittest
from datetime import date
from pathlib import Path

DIRECTORY = Path(__file__).parents[1] / "src/mobility_ml"
sys.path.insert(0, str(DIRECTORY))
spec = importlib.util.spec_from_file_location(
    "repair_prediction_audit", DIRECTORY / "repair_prediction_audit.py"
)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class PredictionAuditTests(unittest.TestCase):
    def pair(self, target=10, group="00000001", component="brakes", prior=None):
        return {
            "target": target,
            "group": group,
            "component": component,
            "priorCount": 1,
            "priorGap": prior,
            "origin": "2023-01-01T00:00:00Z",
            "outcome": "2023-01-11T00:00:00Z",
        }

    def test_baselines_use_training_not_test_target(self):
        train = [self.pair(10), self.pair(30), self.pair(100, component="controls")]
        test = [self.pair(80, prior=7), self.pair(80, component="battery")]
        scores = module.score(train, test)
        self.assertEqual(scores[0]["errors"]["pooled_median"], 50)
        self.assertEqual(scores[0]["errors"]["component_median"], 60)
        self.assertEqual(scores[0]["errors"]["previous_interval"], 73)
        self.assertFalse(scores[1]["supportedComponent"])
        self.assertEqual(scores[1]["errors"]["component_median"], 50)

    def test_device_macro_does_not_overweight_frequent_repairer(self):
        rows = [
            {
                "group": group,
                "supportedComponent": True,
                "errors": {method: error for method in module.METHODS},
            }
            for group, error in [("a", 0), ("a", 0), ("b", 30)]
        ]
        result = module.summarize(rows)
        self.assertEqual(result["metrics"]["ridge"]["maeDays"], 10)
        self.assertEqual(result["metrics"]["ridge"]["deviceMacroMaeDays"], 15)
        self.assertEqual(result["metrics"]["ridge"]["leaveOneDeviceOutMaeRangeDays"], [0, 30])
        self.assertNotIn("group", str(result))

    def test_forward_evaluation_never_uses_future_outcome(self):
        pairs = [self.pair(group=f"{i:08x}") for i in range(21)]
        self.assertEqual(module.forward_scores(pairs, False)["pairs"], 0)

    def test_target_device_excluded_from_forward_training(self):
        past = [self.pair(group=f"{i % 3:08x}") for i in range(21)]
        future = {
            **self.pair(group="00000001"),
            "origin": "2024-01-01T00:00:00Z",
            "outcome": "2024-01-11T00:00:00Z",
        }
        self.assertEqual(module.forward_scores([*past, future], False)["pairs"], 1)
        self.assertEqual(module.forward_scores([*past, future], True)["pairs"], 0)

    def row(self, key="a", component="brakes"):
        return {
            "eventKey": key,
            "deviceGroup": "00000001",
            "components": [component],
            "accident": False,
            "occurredAt": "2024-01-01T00:00:00Z",
            "recordedAt": "2024-01-01T00:00:00Z",
        }

    def test_merge_preserves_components_without_mutating_input(self):
        rows = [self.row(), self.row("b", "controls")]
        merged = module.merge_same_timestamp(rows)
        self.assertEqual(len(merged), 1)
        self.assertEqual(merged[0]["components"], ["brakes", "controls"])
        self.assertEqual(rows[0]["components"], ["brakes"])

    def test_single_event_never_becomes_negative_or_forecast(self):
        report = module.audit(
            {"schemaVersion": "existing-repairs.offline.v1", "rows": [self.row()]},
            date(2026, 10, 22),
        )
        self.assertIsNone(report["componentStatistics"]["brakes"]["observedIntervalMedianDays"])
        self.assertIsNone(report["originalFrozenHoldout"]["metrics"])
        self.assertFalse(report["scope"]["productionDeployment"])
        self.assertNotIn("00000001", str(report))

    def test_duplicate_event_identity_fails_closed(self):
        with self.assertRaisesRegex(ValueError, "duplicate_event_key"):
            module.audit(
                {"schemaVersion": "existing-repairs.offline.v1", "rows": [self.row(), self.row()]},
                date(2026, 10, 22),
            )


if __name__ == "__main__":
    unittest.main()

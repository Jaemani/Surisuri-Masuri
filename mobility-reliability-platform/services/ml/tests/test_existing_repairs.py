import importlib.util
import unittest
from pathlib import Path

# This offline lane is stdlib-only and does not require package-level Torch imports.
spec = importlib.util.spec_from_file_location(
    "existing_repairs", Path(__file__).parents[1] / "src/mobility_ml/existing_repairs.py"
)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
episodes, evaluate, fit_ridge, predict, recommendation, split = (
    getattr(module, name)
    for name in ("episodes", "evaluate", "fit_ridge", "predict", "recommendation", "split")
)


class ExistingRepairTests(unittest.TestCase):
    def row(self, key, date, recorded=None, group="00000001"):
        return {
            "eventKey": key,
            "deviceGroup": group,
            "occurredAt": date,
            "recordedAt": recorded or date,
            "components": ["brakes"],
        }

    def test_terminal_event_is_not_negative_and_no_future_feature(self):
        rows = [self.row("a", "2023-01-01T00:00:00Z"), self.row("b", "2023-02-01T00:00:00Z")]
        pairs, excluded = episodes(rows)
        self.assertEqual(len(pairs), 1)
        self.assertEqual(pairs[0]["priorCount"], 1)
        self.assertIsNone(pairs[0]["priorGap"])
        self.assertEqual(excluded["terminalEventsNotLabeledNegative"], 1)

    def test_late_entered_history_is_not_used(self):
        rows = [
            self.row("a", "2023-01-01T00:00:00Z", "2025-01-01T00:00:00Z"),
            self.row("b", "2023-02-01T00:00:00Z"),
        ]
        self.assertEqual(episodes(rows)[0], [])

    def test_same_time_pairs_do_not_invent_zero_day_recurrence(self):
        pairs, excluded = episodes(
            [self.row("a", "2023-01-01T00:00:00Z"), self.row("b", "2023-01-01T00:00:00Z")]
        )
        self.assertEqual(pairs, [])
        self.assertEqual(excluded["sameTimestampPairsExcluded"], 1)

    def test_group_and_time_separation(self):
        rows = [
            {"group": "00000001", "origin": "2022", "outcome": "2023"},
            {"group": "00000000", "origin": "2024", "outcome": "2025"},
            {"group": "00000001", "origin": "2023", "outcome": "2025"},
        ]
        train, test = split(rows, "2024")
        self.assertEqual(len(train), 1)
        self.assertEqual(len(test), 1)
        self.assertFalse({r["group"] for r in train} & {r["group"] for r in test})

    def test_small_data_abstains(self):
        self.assertEqual(evaluate([], "2024")["status"], "data_insufficient")

    def test_ridge_constant_target(self):
        rows = [{"target": 31, "component": "brakes", "priorCount": 1, "priorGap": None}] * 20
        self.assertAlmostEqual(predict(rows[0], fit_ridge(rows)), 31, places=6)

    def test_recommendation_never_claims_risk_or_safety(self):
        self.assertIsNone(recommendation("battery", 0)["riskProbability"])
        self.assertEqual(recommendation("brakes", 3)["basis"], "recorded_component_repair_history")
        self.assertEqual(recommendation("brakes", 0, True)["action"], "contact_repair_center")


if __name__ == "__main__":
    unittest.main()

"""Offline retrospective interval experiment, NOT a failure/accident risk estimator.

Input is a private allowlisted export. Final observed events have no known follow-up
and are not negative labels. The target is conditional on a later recorded repair.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import statistics
from collections import defaultdict
from datetime import datetime
from pathlib import Path

COMPONENTS = ("battery", "brakes", "controls", "wheel_tire", "seat_frame", "other")
VERSION = "existing-repairs-interval.r1"
LABEL = "days_to_next_recorded_same_component_repair_conditional_on_observation"


def timestamp(value):
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        raise ValueError("timezone_required")
    return parsed.timestamp()


def episodes(rows):
    """Only history available by the origin time becomes a feature."""
    groups = defaultdict(list)
    for row in rows:
        if timestamp(row["recordedAt"]) > timestamp(row["occurredAt"]):
            continue  # no as-of availability proof: no retrospectively leaked history
        for component in row["components"]:
            if component not in COMPONENTS:
                raise ValueError("unknown_component")
            groups[(row["deviceGroup"], component)].append(row)
    result = []
    excluded_zero_gap = 0
    for (group, component), events in groups.items():
        events.sort(key=lambda row: (row["occurredAt"], row["eventKey"]))
        for index, (origin, outcome) in enumerate(zip(events, events[1:], strict=False)):
            days = (timestamp(outcome["occurredAt"]) - timestamp(origin["occurredAt"])) / 86400
            if days <= 0:
                excluded_zero_gap += 1
                continue
            prior_gap = (
                None
                if index == 0
                else (timestamp(origin["occurredAt"]) - timestamp(events[index - 1]["occurredAt"]))
                / 86400
            )
            result.append(
                {
                    "group": group,
                    "component": component,
                    "origin": origin["occurredAt"],
                    "outcome": outcome["occurredAt"],
                    "target": days,
                    "priorCount": index + 1,
                    "priorGap": prior_gap,
                }
            )
    return result, {
        "sameTimestampPairsExcluded": excluded_zero_gap,
        "terminalEventsNotLabeledNegative": len(groups),
    }


def split(rows, cutoff):
    """Holdout devices chosen independently of outcomes; train labels pre-cutoff."""
    held_out = {row["group"] for row in rows if int(row["group"][:8], 16) % 5 == 0}
    train = [row for row in rows if row["group"] not in held_out and row["outcome"] < cutoff]
    test = [row for row in rows if row["group"] in held_out and row["origin"] >= cutoff]
    return train, test


def features(row):
    return [
        1.0,
        math.log1p(row["priorCount"]),
        math.log1p(row["priorGap"] or 0),
        float(row["priorGap"] is None),
        *[float(row["component"] == component) for component in COMPONENTS[:-1]],
    ]


def fit_ridge(rows, alpha=10.0):
    """Fixed alpha, no test-driven hyperparameter search; log-days target."""
    x = [features(row) for row in rows]
    size = len(x[0])
    matrix = [
        [sum(v[i] * v[j] for v in x) + (alpha if i == j and i else 0) for j in range(size)]
        for i in range(size)
    ]
    rhs = [
        sum(v[i] * math.log1p(row["target"]) for v, row in zip(x, rows, strict=True))
        for i in range(size)
    ]
    for i in range(size):
        pivot = max(range(i, size), key=lambda j: abs(matrix[j][i]))
        matrix[i], matrix[pivot] = matrix[pivot], matrix[i]
        rhs[i], rhs[pivot] = rhs[pivot], rhs[i]
        scale = matrix[i][i]
        if abs(scale) < 1e-12:
            raise ValueError("singular_matrix")
        matrix[i] = [v / scale for v in matrix[i]]
        rhs[i] /= scale
        for j in range(size):
            if j == i:
                continue
            scale = matrix[j][i]
            matrix[j] = [a - scale * b for a, b in zip(matrix[j], matrix[i], strict=True)]
            rhs[j] -= scale * rhs[i]
    return rhs


def predict(row, coefficients):
    return max(0, math.expm1(sum(a * b for a, b in zip(features(row), coefficients, strict=True))))


def evaluate(rows, cutoff):
    pairs, exclusions = episodes(rows)
    train, test = split(pairs, cutoff)
    counts = {
        component: sum(row["component"] == component for row in pairs) for component in COMPONENTS
    }
    report = {
        "experimentVersion": VERSION,
        "target": LABEL,
        "notAccidentProbability": True,
        "cutoff": cutoff,
        "pairCounts": counts,
        "trainPairs": len(train),
        "testPairs": len(test),
        "trainGroups": len({row["group"] for row in train}),
        "testGroups": len({row["group"] for row in test}),
        "excluded": exclusions,
        "deploymentAllowed": False,
    }
    if len(train) < 20 or len(test) < 5 or len({row["group"] for row in test}) < 2:
        return {**report, "status": "data_insufficient", "metrics": None}
    coefficients = fit_ridge(train)
    baseline = statistics.median(row["target"] for row in train)
    ridge_mae = statistics.mean(abs(row["target"] - predict(row, coefficients)) for row in test)
    median_mae = statistics.mean(abs(row["target"] - baseline) for row in test)
    return {
        **report,
        "status": "exploratory_retrospective_only",
        "metrics": {
            "ridgeMAEDays": round(ridge_mae, 3),
            "medianBaselineMAEDays": round(median_mae, 3),
            "ridgeBeatsBaseline": ridge_mae < median_mae,
        },
        "testUsedToSelectModel": False,
        "finalOfflineFit": {
            "pairCount": len(pairs),
            "fittedAfterHoldoutEvaluation": True,
            "coefficients": fit_ridge(pairs),
            "alpha": 10.0,
            "deploymentAllowed": False,
        },
    }


def recommendation(component, historical_events, explicit_issue=False):
    """Safe output adapter: no fitted intervals become service/safety deadlines."""
    if component not in COMPONENTS:
        raise ValueError("unknown_component")
    if explicit_issue:
        return {
            "status": "reported_issue",
            "action": "contact_repair_center",
            "basis": "explicit_observation_not_model",
            "riskProbability": None,
            "message": "현재 이상을 느낀다면 사용을 중단하고 수리 담당자에게 문의하세요.",
        }
    if historical_events == 0:
        return {
            "status": "data_insufficient",
            "action": "routine_self_check",
            "basis": "no_component_history",
            "riskProbability": None,
            "message": (
                "이 부위의 기록이 부족합니다. 안전하다는 뜻은 아닙니다. "
                "사용 전 자가점검을 해주세요."
            ),
        }
    return {
        "status": "history_based",
        "action": "routine_self_check",
        "basis": "recorded_component_repair_history",
        "riskProbability": None,
        "message": (
            "이 부위의 수리 이력이 있습니다. 사용 전 상태를 확인하고 "
            "이상이 있으면 점검을 요청하세요."
        ),
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("dataset", type=Path)
    # Chosen from event-count coverage only, before inspecting held-out outcomes/metrics.
    parser.add_argument("--cutoff", default="2024-04-01T00:00:00.000Z")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    payload = args.dataset.read_bytes()
    source = json.loads(payload)
    report = evaluate(source["rows"], args.cutoff)
    report["datasetSha256"] = hashlib.sha256(payload).hexdigest()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    main()

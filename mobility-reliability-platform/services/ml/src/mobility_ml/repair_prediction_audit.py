"""Aggregate-only, offline audit of the frozen repair export; never deploys predictions.

The old holdout has already been inspected. All added comparisons are exploratory.
No follow-up/exposure is invented, and no absence of a repair becomes a negative label.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import statistics
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

from existing_repairs import COMPONENTS, episodes, fit_ridge, predict, split, timestamp

VERSION = "repair-prediction-audit.v1"
CUTOFF = "2024-04-01T00:00:00.000Z"
METHODS = ("ridge", "pooled_median", "component_median", "previous_interval")


def quantile(values, fraction):
    values = sorted(values)
    if not values:
        return None
    position = (len(values) - 1) * fraction
    low = int(position)
    high = min(low + 1, len(values) - 1)
    return round(values[low] + (values[high] - values[low]) * (position - low), 3)


def score(train, test):
    """Every baseline learns only from train; previous gap was available at origin."""
    if not train or not test:
        return []
    coefficients = fit_ridge(train)
    pooled = statistics.median(row["target"] for row in train)
    components = defaultdict(list)
    for row in train:
        components[row["component"]].append(row["target"])
    result = []
    for row in test:
        component = (
            statistics.median(components[row["component"]])
            if (components[row["component"]])
            else pooled
        )
        predictions = {
            "ridge": predict(row, coefficients),
            "pooled_median": pooled,
            "component_median": component,
            "previous_interval": row["priorGap"] if row["priorGap"] is not None else component,
        }
        result.append(
            {
                "group": row["group"],
                "component": row["component"],
                "target": row["target"],
                "supportedComponent": bool(components[row["component"]]),
                "errors": {name: abs(row["target"] - value) for name, value in predictions.items()},
            }
        )
    return result


def summarize(scored):
    """Do not return pseudonyms, individual predictions, dates, or source records."""
    if not scored:
        return {"pairs": 0, "devices": 0, "metrics": None}
    groups = {row["group"] for row in scored}
    metrics = {}
    for method in METHODS:
        errors = [row["errors"][method] for row in scored]
        per_group = [
            statistics.mean(row["errors"][method] for row in scored if row["group"] == group)
            for group in groups
        ]
        leave_one_out = (
            [
                statistics.mean(row["errors"][method] for row in scored if row["group"] != group)
                for group in groups
            ]
            if len(groups) > 1
            else []
        )
        metrics[method] = {
            "maeDays": round(statistics.mean(errors), 3),
            "deviceMacroMaeDays": round(statistics.mean(per_group), 3),
            "medianAbsoluteErrorDays": quantile(errors, 0.5),
            "within30DaysCount": sum(error <= 30 for error in errors),
            "leaveOneDeviceOutMaeRangeDays": (
                [round(min(leave_one_out), 3), round(max(leave_one_out), 3)]
                if leave_one_out
                else None
            ),
        }
    return {
        "pairs": len(scored),
        "devices": len(groups),
        "unsupportedComponentPairs": sum(not row["supportedComponent"] for row in scored),
        "metrics": metrics,
    }


def forward_scores(pairs, exclude_same_device):
    """Sensitivity only, not a new untouched test or a model selection procedure."""
    scored = []
    for row in pairs:
        train = [
            candidate
            for candidate in pairs
            if timestamp(candidate["outcome"]) < timestamp(row["origin"])
            and (not exclude_same_device or candidate["group"] != row["group"])
        ]
        # Engineering reporting floor, NOT a statistical adequacy guarantee.
        if len(train) >= 20 and len({item["group"] for item in train}) >= 3:
            scored.extend(score(train, [row]))
    return summarize(scored)


def merge_same_timestamp(rows):
    """Sensitivity: one device/time visit with component union; no source rewrite."""
    groups = defaultdict(list)
    for row in rows:
        groups[(row["deviceGroup"], row["occurredAt"])].append(row)
    merged = []
    for events in groups.values():
        merged.append(
            {
                **events[0],
                "eventKey": min(event["eventKey"] for event in events),
                "recordedAt": max(event["recordedAt"] for event in events),
                "components": sorted({part for event in events for part in event["components"]}),
                "accident": any(event["accident"] for event in events),
            }
        )
    return merged


def audit(source, as_of):
    if source.get("schemaVersion") != "existing-repairs.offline.v1":
        raise ValueError("unsupported_source_schema")
    rows = source["rows"]
    if not rows:
        raise ValueError("empty_dataset")
    if len({row["eventKey"] for row in rows}) != len(rows):
        raise ValueError("duplicate_event_key")
    pairs, exclusions = episodes(rows)
    train, test = split(pairs, CUTOFF)
    components = {}
    for component in COMPONENTS:
        events = [row for row in rows if component in row["components"]]
        intervals = [row for row in pairs if row["component"] == component]
        targets = [row["target"] for row in intervals]
        components[component] = {
            "records": len(events),
            "devices": len({row["deviceGroup"] for row in events}),
            "recurrencePairs": len(intervals),
            "recurrenceDevices": len({row["group"] for row in intervals}),
            "observedIntervalMedianDays": quantile(targets, 0.5),
            "observedIntervalQ1Q3Days": [quantile(targets, 0.25), quantile(targets, 0.75)]
            if targets
            else None,
            "notLifetimeOrFailureProbability": True,
        }
    latest = max(row["occurredAt"] for row in rows)
    history_counts = Counter(
        (row["deviceGroup"], component) for row in rows for component in row["components"]
    )
    device_count = len({row["deviceGroup"] for row in rows})
    merged = merge_same_timestamp(rows)
    merged_pairs, merged_exclusions = episodes(merged)
    merged_train, merged_test = split(merged_pairs, CUTOFF)
    return {
        "version": VERSION,
        "asOfDate": as_of.isoformat(),
        "sourceSemantics": "existing_Firebase_repair_records_not_independently_field_verified",
        "records": len(rows),
        "devices": len({row["deviceGroup"] for row in rows}),
        "accidentMarkedRepairs": sum(row["accident"] is True for row in rows),
        "dateRange": [min(row["occurredAt"] for row in rows), latest],
        "daysSinceLatestRecord": (as_of - date.fromisoformat(latest[:10])).days,
        "historyAvailabilityNotPredictionEligibility": {
            "deviceComponentSlots": device_count * len(COMPONENTS),
            "withRecordedHistory": len(history_counts),
            "withAtLeastTwoRecords": sum(count >= 2 for count in history_counts.values()),
            "withOneRecord": sum(count == 1 for count in history_counts.values()),
            "withoutRecordedHistory": device_count * len(COMPONENTS) - len(history_counts),
        },
        "recordsByYear": dict(sorted(Counter(row["occurredAt"][:4] for row in rows).items())),
        "recordsJanuaryThroughMay2024": sum(
            "2024-01" <= row["occurredAt"][:7] <= "2024-05" for row in rows
        ),
        "recordedAtEqualsOccurredAt": sum(row["recordedAt"] == row["occurredAt"] for row in rows),
        "lateRecordedRowsExcluded": sum(
            timestamp(row["recordedAt"]) > timestamp(row["occurredAt"]) for row in rows
        ),
        "sourceExclusions": source.get("excluded", {}),
        "pairExclusions": exclusions,
        "componentStatistics": components,
        "originalFrozenHoldout": {
            "cutoff": CUTOFF,
            "trainPairs": len(train),
            "trainDevices": len({row["group"] for row in train}),
            **summarize(score(train, test)),
        },
        "exploratoryForwardEvaluation": {
            "knownDeviceHistoryAllowed": forward_scores(pairs, False),
            "excludeTargetDeviceFromTraining": forward_scores(pairs, True),
            "notUntouchedHoldout": True,
            "minimumTrainingPairs": 20,
            "minimumTrainingDevices": 3,
        },
        "sameTimestampMergeSensitivity": {
            "mergedRecords": len(merged),
            "removedRows": len(rows) - len(merged),
            "pairExclusions": merged_exclusions,
            "trainPairs": len(merged_train),
            **summarize(score(merged_train, merged_test)),
        },
        "scope": {
            "productionDeployment": False,
            "individualPredictionsPublished": False,
            "newIndependentValidation": False,
            "calibratedPredictionIntervalAvailable": False,
            "gpsFeaturesUsed": False,
            "seasonalCausalEffectEstimated": False,
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", type=Path)
    parser.add_argument("--as-of", type=date.fromisoformat, required=True)
    args = parser.parse_args()
    # Read only: no model/data overwrite, no network call and no individual export.
    payload = args.dataset.read_bytes()
    report = audit(json.loads(payload), args.as_of)
    report["datasetSha256"] = hashlib.sha256(payload).hexdigest()
    print(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()

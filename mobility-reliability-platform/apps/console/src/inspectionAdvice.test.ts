import { describe, expect, it } from "vitest";
import evidence from "./data/existingRepairEvidence.json";
import { inspectionAdvice } from "./inspectionAdvice";

describe("inspection advice evidence boundary", () => {
  it("refers an explicitly reported issue, not a model probability", () => {
    expect(inspectionAdvice({ historicalRepairCount: 0, explicitIssueReported: true }).evidence)
      .toBe("reported_issue");
  });
  it("uses verified historical repair evidence without inferring current failure", () => {
    const result = inspectionAdvice({ historicalRepairCount: 3, explicitIssueReported: false });
    expect(result.evidence).toBe("recorded_history");
    expect(result.riskProbability).toBeNull();
    expect(result.inspectionDeadline).toBeNull();
  });
  it.each([0, null])("abstains for missing or absent history (%s)", (historicalRepairCount) => {
    expect(inspectionAdvice({ historicalRepairCount, explicitIssueReported: false }).message)
      .toContain("안전하다는 뜻은 아닙니다");
  });
  it.each([-1, NaN, Infinity, 1.5])("rejects an invalid history count (%s)", (historicalRepairCount) => {
    expect(() => inspectionAdvice({ historicalRepairCount, explicitIssueReported: false }))
      .toThrow("INVALID_REPAIR_COUNT");
  });
  it("keeps sparse battery support explicit and fixture free of identities", () => {
    expect(evidence.components.find((component) => component.code === "battery")?.recurrencePairs)
      .toBe(0);
    const serialized = JSON.stringify(evidence);
    expect(serialized).not.toMatch(/phone|firebaseUid|deviceId|personId|latitude|longitude|memo/i);
    expect(evidence.testPairs).toBe(7);
    expect(evidence.eligibleRepairs + evidence.excludedRecords).toBe(evidence.sourceRepairs);
    expect(evidence.components.reduce((sum, component) => sum + component.recurrencePairs, 0))
      .toBe(evidence.conditionalPairs);
  });
});

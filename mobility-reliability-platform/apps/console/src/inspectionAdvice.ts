export type InspectionEvidence = "reported_issue" | "recorded_history" | "insufficient";

export type InspectionAdviceInput = {
  historicalRepairCount: number | null;
  explicitIssueReported: boolean;
};

export function inspectionAdvice(input: InspectionAdviceInput) {
  if (input.historicalRepairCount !== null &&
      (!Number.isSafeInteger(input.historicalRepairCount) || input.historicalRepairCount < 0)) {
    throw new Error("INVALID_REPAIR_COUNT");
  }
  if (input.explicitIssueReported) {
    return {
      evidence: "reported_issue" as InspectionEvidence,
      title: "수리 담당자에게 문의",
      message: "현재 이상을 느낀다면 사용을 중단하고 수리 담당자에게 문의하세요.",
      basis: "사용자가 명시적으로 보고한 현재 이상",
      riskProbability: null,
      inspectionDeadline: null,
    };
  }
  if (input.historicalRepairCount !== null && input.historicalRepairCount > 0) {
    return {
      evidence: "recorded_history" as InspectionEvidence,
      title: "수리 이력 부위 자가점검",
      message: "이 부위의 수리 이력이 있습니다. 사용 전 상태를 확인하고 이상이 있으면 점검을 요청하세요.",
      basis: "확인된 해당 부위 수리 이력",
      riskProbability: null,
      inspectionDeadline: null,
    };
  }
  return {
    evidence: "insufficient" as InspectionEvidence,
    title: "기록 부족 · 사용 전 자가점검",
    message: "이 부위의 기록이 부족합니다. 안전하다는 뜻은 아닙니다. 사용 전 자가점검을 해주세요.",
    basis: "해당 부위의 확인 가능한 기록 없음",
    riskProbability: null,
    inspectionDeadline: null,
  };
}

export type MobilityDemoInput = { part: string; km30: number; daysSinceRepair: number; priorRepairs: number };
export const mobilityDemoRows: Array<MobilityDemoInput & { device: number; repairedWithin30Days: number }>;
export function predictMobilityDemo(input: MobilityDemoInput): number | null;
export const mobilityDemoEvaluation: { source: string; model: string; trainDevices: number; testDevices: number; trainRows: number; testRows: number; brier: number; baselineBrier: number };
export function evaluateMobilityAblations(): { source: string; rows: number; trainDevices: number; testDevices: number; constant: MobilityMetrics; historyOnly: MobilityMetrics; mobilityAndHistory: MobilityMetrics; brierGainDeviceBootstrap95: number[]; parts: Array<MobilityMetrics & { part: string }> };
export type MobilityMetrics = { n: number; positives: number; prevalence: number; brier: number; auc: number | null; top20Precision: number; top20Recall: number | null };
export function mobilityDemoScenario(key: 'usual' | 'increased' | 'after_repair'): { source: string; asOf: string; km30: number; activeDays: number; trips: Array<{date: string; km: number}>; parts: Array<MobilityDemoInput & { repairs: Array<{date: string; part: string}>; probability: number; action: string }> };

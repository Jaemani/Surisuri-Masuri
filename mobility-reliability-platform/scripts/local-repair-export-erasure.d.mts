export type ErasureLedger = { schemaVersion: 'local-repair-erasure-exclusions.v1'; deviceGroups: string[]; eventKeys: string[]; requestDigests: string[] };
export function sha256(bytes: string | Buffer): string;
export function managedInventoryVersion(tenantId: string, inventory: unknown): string;
export function ledgerSha256(ledger: ErasureLedger): string;
export function excludedByErasure(row: { deviceGroup: string; eventKey: string }, ledger: ErasureLedger): boolean;
export function planLocalExportErasure(input: {
  datasetBytes: Buffer; manifest: Record<string, unknown>; key: Buffer; ledger: ErasureLedger;
  request: { schemaVersion: string; requestDigest: string; generation: number; identityInventoryComplete: boolean; legacyDeviceIds: string[]; legacyRepairIds: string[]; expectedNoLegacySubject?: boolean };
}): { summary: { beforeDatasetSha256: string; afterDatasetSha256: string; removedRows: number; pseudonymKeyBaselineVerified: boolean }; planDigest: string; afterBytes: Buffer; afterManifest: Record<string, unknown>; afterLedger: ErasureLedger };

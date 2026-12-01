export type RepairResearchEvidence = {
  observedAt: string
  source: string
  sourceRepairs: number
  eligibleRepairs: number
  deviceGroups: number
  accidentFlagRecords: number
  dateRange: string[]
  excludedRecords: number
  trainPairs: number
  trainGroups: number
  testPairs: number
  testGroups: number
  ridgeMAEDays: number
  medianBaselineMAEDays: number
  datasetSha256: string
  components: Array<{ code: string; label: string; repairRecords: number; recurrencePairs: number }>
}

export type ResearchAnalysisProjection = {
  tenantId: string
  status: 'ready' | 'blocked' | 'invalidated'
  inventoryVersion: string | null
  datasetSha256: string | null
  artifactIds: string[]
}

export type RegisteredResearchArtifact = {
  source: 'managed' | 'fixture'
  artifactId: string
  tenantId: string
  inventoryVersion: string
  datasetSha256: string
  evidence: RepairResearchEvidence
}

export type ResearchAnalysisView =
  | { status: 'loading' }
  | { status: 'unavailable'; reason: 'missing' | 'invalid' | 'foreign' | 'blocked' | 'invalidated' | 'unregistered' | 'stale' | 'request_failed' }
  | { status: 'ready'; tenantId: string; fixture: boolean; evidence: RepairResearchEvidence }

const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const nonempty = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 128 && value.trim() === value
const hash = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)

export function parseResearchAnalysisProjection(value: unknown): ResearchAnalysisProjection | null {
  if (!record(value) || Object.keys(value).some((key) => !['tenantId', 'status', 'inventoryVersion', 'datasetSha256', 'artifactIds'].includes(key)) ||
      !nonempty(value.tenantId) || !['ready', 'blocked', 'invalidated'].includes(String(value.status)) ||
      value.inventoryVersion !== null && !nonempty(value.inventoryVersion) || value.datasetSha256 !== null && !hash(value.datasetSha256) ||
      !Array.isArray(value.artifactIds) || value.artifactIds.length > 100 || !value.artifactIds.every(nonempty) ||
      new Set(value.artifactIds).size !== value.artifactIds.length) return null
  return value as ResearchAnalysisProjection
}

export function resolveResearchAnalysis(input: {
  tenantId: string
  projection: unknown
  artifacts: readonly RegisteredResearchArtifact[]
  allowFixture?: boolean
}): ResearchAnalysisView {
  const unavailable = (reason: Extract<ResearchAnalysisView, { status: 'unavailable' }>['reason']): ResearchAnalysisView => ({ status: 'unavailable', reason })
  if (input.projection === undefined || input.projection === null) return unavailable('missing')
  const projection = parseResearchAnalysisProjection(input.projection)
  if (!projection) return unavailable('invalid')
  if (!nonempty(input.tenantId) || projection.tenantId !== input.tenantId) return unavailable('foreign')
  if (projection.status !== 'ready') return unavailable(projection.status)
  if (!projection.inventoryVersion || !projection.datasetSha256 || projection.artifactIds.length === 0) return unavailable('invalid')
  const artifact = input.artifacts.find((candidate) => candidate.artifactId === 'existing-repair-evidence' &&
    candidate.tenantId === input.tenantId && projection.artifactIds.includes(candidate.artifactId))
  if (!artifact || artifact.source !== 'managed' && !(input.allowFixture === true && artifact.source === 'fixture')) return unavailable('unregistered')
  if (!nonempty(artifact.inventoryVersion) || !hash(artifact.datasetSha256) || artifact.inventoryVersion !== projection.inventoryVersion ||
      artifact.datasetSha256 !== projection.datasetSha256 || artifact.evidence.datasetSha256 !== artifact.datasetSha256) return unavailable('stale')
  return { status: 'ready', tenantId: input.tenantId, fixture: artifact.source === 'fixture', evidence: artifact.evidence }
}

// No legacy research JSON is registered as managed. It has no verified
// inventoryVersion, so a ready server flag alone must not expose its metrics.
// Future approved artifacts must carry their actual tenant/version/hash here.
export const registeredManagedResearchArtifacts: readonly RegisteredResearchArtifact[] = []

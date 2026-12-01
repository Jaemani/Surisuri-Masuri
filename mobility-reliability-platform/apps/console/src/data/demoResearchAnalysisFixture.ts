import evidence from './existingRepairEvidence.json'
import type { RegisteredResearchArtifact, ResearchAnalysisProjection } from './researchAnalysisAdapter'

/** Demo/test presentation only, never a verified production inventory version. */
export function demoResearchAnalysisFixture(tenantId: string): {
  projection: ResearchAnalysisProjection
  artifact: RegisteredResearchArtifact
} {
  const artifact: RegisteredResearchArtifact = {
    source: 'fixture', artifactId: 'existing-repair-evidence', tenantId,
    inventoryVersion: 'fixture-existing-repairs-v1', datasetSha256: evidence.datasetSha256, evidence,
  }
  return { artifact, projection: { tenantId, status: 'ready', inventoryVersion: artifact.inventoryVersion,
    datasetSha256: artifact.datasetSha256, artifactIds: [artifact.artifactId] } }
}

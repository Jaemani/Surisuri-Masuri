import { describe, expect, it } from 'vitest'
import { demoResearchAnalysisFixture } from './demoResearchAnalysisFixture'
import { parseResearchAnalysisProjection, registeredManagedResearchArtifacts, resolveResearchAnalysis, type RegisteredResearchArtifact } from './researchAnalysisAdapter'

const fixture = demoResearchAnalysisFixture('tenant-a')
const managed: RegisteredResearchArtifact = { ...fixture.artifact, source: 'managed', inventoryVersion: 'test-managed-inventory-v1' }
const ready = { ...fixture.projection, inventoryVersion: managed.inventoryVersion }
const resolve = (projection: unknown, artifacts: RegisteredResearchArtifact[] = [managed]) => resolveResearchAnalysis({ tenantId: 'tenant-a', projection, artifacts })

describe('managed research analysis validity consumer', () => {
  it('requires the selected tenant, registered artifact, inventory and dataset to all match', () => {
    expect(resolve(ready)).toMatchObject({ status: 'ready', tenantId: 'tenant-a', fixture: false, evidence: { datasetSha256: managed.datasetSha256 } })
    expect(resolve({ ...ready, tenantId: 'tenant-b' })).toEqual({ status: 'unavailable', reason: 'foreign' })
    expect(resolve(ready, [{ ...managed, tenantId: 'tenant-b' }])).toEqual({ status: 'unavailable', reason: 'unregistered' })
  })
  it.each([undefined, null])('never falls back to old static evidence for missing projection %s', (projection) => {
    expect(resolve(projection)).toEqual({ status: 'unavailable', reason: 'missing' })
  })
  it.each(['blocked', 'invalidated'] as const)('honors authoritative %s even with matching local bytes', (status) => {
    expect(resolve({ ...ready, status })).toEqual({ status: 'unavailable', reason: status })
    expect(resolve({ tenantId: 'tenant-a', status, inventoryVersion: null, datasetSha256: null, artifactIds: [] })).toEqual({ status: 'unavailable', reason: status })
  })
  it.each([
    { ...ready, status: 'unknown' }, { ...ready, inventoryVersion: undefined }, { ...ready, datasetSha256: 'not-a-hash' },
    { ...ready, artifactIds: ['existing-repair-evidence', 'existing-repair-evidence'] },
    { ...ready, artifactIds: [] }, { ...ready, privateObjectPath: 'must-not-be-a-client-contract' },
  ])('fails closed for malformed or unsafe DTO %#', (projection) => {
    expect(resolve(projection).status).toBe('unavailable')
  })
  it('does not treat a guessed ready flag or a different artifact ID as registration', () => {
    expect(resolve(ready, []).status).toBe('unavailable')
    expect(resolve({ ...ready, artifactIds: ['different-artifact'] })).toEqual({ status: 'unavailable', reason: 'unregistered' })
    expect(registeredManagedResearchArtifacts).toEqual([])
  })
  it.each([
    { ...ready, inventoryVersion: 'old-inventory' }, { ...ready, datasetSha256: 'b'.repeat(64) },
  ])('rejects stale inventory/dataset %#', (projection) => {
    expect(resolve(projection)).toEqual({ status: 'unavailable', reason: 'stale' })
  })
  it('binds the payload dataset hash as well as its envelope', () => {
    expect(resolve(ready, [{ ...managed, evidence: { ...managed.evidence, datasetSha256: 'a'.repeat(64) } }])).toEqual({ status: 'unavailable', reason: 'stale' })
    expect(resolve(ready, [{ ...managed, inventoryVersion: '' }])).toEqual({ status: 'unavailable', reason: 'stale' })
  })
  it('requires explicit fixture authority and never registers fixture as production', () => {
    expect(resolveResearchAnalysis({ tenantId: 'tenant-a', projection: fixture.projection, artifacts: [fixture.artifact] })).toEqual({ status: 'unavailable', reason: 'unregistered' })
    expect(resolveResearchAnalysis({ tenantId: 'tenant-a', projection: fixture.projection, artifacts: [fixture.artifact], allowFixture: true })).toMatchObject({ status: 'ready', fixture: true })
  })
  it('accepts only the documented safe nullable DTO schema', () => {
    expect(parseResearchAnalysisProjection({ tenantId: 'tenant-a', status: 'blocked', inventoryVersion: null, datasetSha256: null, artifactIds: [] })).not.toBeNull()
    expect(parseResearchAnalysisProjection({ ...ready, artifactIds: [123] })).toBeNull()
  })
})

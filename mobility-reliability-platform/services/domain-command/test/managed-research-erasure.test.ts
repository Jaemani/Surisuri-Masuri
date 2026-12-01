import { describe, expect, test } from 'vitest';
import { assertManagedResearchState, filterManagedResearch, managedResearchValidity, validateResearchScope } from '../src/managed-research-erasure.js';
import { managedFixture } from './managed-research-fixture.js';

describe('server managed research erasure', () => {
  test('only target pseudonyms and affected artifact lineage are erased; ledger prevents reingestion', () => {
    const { state, scope, request } = managedFixture();
    const result = filterManagedResearch(state, scope, request);
    expect(result.removedRows).toBe(1);
    expect(JSON.parse(result.state.dataset_json).rows).toEqual([JSON.parse(state.dataset_json).rows[1]]);
    expect(result.state.artifacts.affected).toEqual({ storage: 'managed', status: 'invalidated', source_dataset_sha256: state.manifest.datasetSha256 });
    expect(result.state.artifacts.unrelated).toEqual(state.artifacts.unrelated);
    expect(result.affectedArtifacts).toEqual(['affected']);
    expect(result.state.exclusions.requestDigests).toContain(result.requestDigest);
    expect(filterManagedResearch(result.state, scope, request).removedRows).toBe(0);
    expect(assertManagedResearchState(result.state)).toBe(result.state);
  });
  test('missing, foreign, malformed UID/generation and tampered alias inventory fail closed', () => {
    const { scope, request } = managedFixture();
    for (const value of [undefined, { ...scope, firebase_uid: 'foreign' }, { ...scope, generation: 2 }, { ...scope, generation: NaN }, { ...scope, legacy_device_ids: ['../invalid'] }, { ...scope, alias_inventory_hash: '0'.repeat(64) }]) {
      expect(() => validateResearchScope(value, request)).toThrow();
    }
    const reordered = Object.fromEntries(Object.entries(scope).sort(([a], [b]) => a.localeCompare(b)));
    expect(validateResearchScope(reordered as typeof scope, request)).toEqual(scope);
  });
  test('unmanaged, incomplete, staged, changed key and missing baseline fail closed', () => {
    const { state } = managedFixture();
    for (const mutate of [
      (s: typeof state) => { s.inventory.unmanaged_copies_cleared = false; },
      (s: typeof state) => { s.inventory.consumer_inventory_complete = false; },
      (s: typeof state) => { s.status = 'staged'; },
      (s: typeof state) => { s.pseudonym_key_base64 = Buffer.alloc(32, 9).toString('base64'); },
      (s: typeof state) => { delete s.manifest.pseudonymKeySha256; },
      (s: typeof state) => { s.inventory.artifacts = {}; },
    ]) { const broken = structuredClone(state); mutate(broken); expect(() => assertManagedResearchState(broken)).toThrow(); }
  });
  test('projection is tenant bound and exposes only safe validity metadata', () => {
    const { state } = managedFixture();
    const dto = managedResearchValidity(state.tenant_id, state);
    expect(Object.keys(dto).sort()).toEqual(['artifactIds', 'datasetSha256', 'inventoryVersion', 'status', 'tenantId']);
    expect(dto.status).toBe('ready'); expect(dto.artifactIds).toEqual(['affected']);
    expect(JSON.stringify(dto)).not.toContain('synthetic-user');
    expect(managedResearchValidity('foreign-tenant', state)).toEqual({ tenantId: 'foreign-tenant', status: 'blocked', inventoryVersion: null, datasetSha256: null, artifactIds: [] });
    expect(managedResearchValidity(state.tenant_id, undefined).status).toBe('blocked');
  });
});

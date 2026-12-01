import { describe, expect, it } from 'vitest'
import type { Firestore } from 'firebase-admin/firestore'

import { buildCanonicalConsoleSnapshot } from './firebaseCanonicalConsoleProjection'
import { buildFirebaseConsoleSnapshot } from './firebaseConsoleProjection'

type RecordValue = Record<string, unknown>
type Collections = Record<string, Record<string, RecordValue>>

const snapshot = (records: Record<string, RecordValue> = {}) => ({
  docs: Object.entries(records).map(([id, value]) => ({ id, data: () => value })),
})

/** Small structural fake: the adapter only needs collection/doc/query snapshots. */
const firestore = (collections: Collections): Firestore => {
  const collection = (path: string): any => ({
    doc: (id: string) => document(`${path}/${id}`),
    get: async () => snapshot(collections[path]),
    where: (field: string, _operator: string, expected: unknown) => ({
      get: async () => snapshot(Object.fromEntries(Object.entries(collections[path] ?? {}).filter(([, value]) => value[field] === expected))),
    }),
    orderBy: () => ({ limit: () => ({ get: async () => snapshot(collections[path]) }) }),
  })
  const document = (path: string): any => {
    const separator = path.lastIndexOf('/')
    const collectionPath = path.slice(0, separator)
    const id = path.slice(separator + 1)
    const value = collections[collectionPath]?.[id]
    return {
      exists: value !== undefined,
      data: () => value,
      collection: (name: string) => collection(`${path}/${name}`),
      get: async () => ({ exists: value !== undefined, data: () => value }),
    }
  }
  return { collection } as Firestore
}

const activeTenant = (tenantId = 'tenant-a'): Collections => ({
  tenants: { [tenantId]: { tenant_id: tenantId, status: 'active' } },
})

describe('canonical Firebase console projection integrity', () => {
  it('includes only explicitly tenant-bound global legacy reports and tasks', async () => {
    const db = firestore({
      ...activeTenant(),
      user_welfare_reports: {
        same: { tenant_id: 'tenant-a', userId: 'member-a' },
        foreign: { tenant_id: 'tenant-b', userId: 'member-b' },
        unbound: { userId: 'member-unbound' },
      },
      welfare_tasks: {
        same: { tenant_id: 'tenant-a' },
        foreign: { tenant_id: 'tenant-b' },
        unbound: { state: 'legacy' },
      },
    })

    const result = await buildCanonicalConsoleSnapshot(db, 'tenant-a')

    expect(result?.reports).toHaveLength(1)
    expect(result?.source.collectionCounts).toMatchObject({ reports: 1, tasks: 1 })
    expect(JSON.stringify(result)).not.toContain('member-b')
    expect(JSON.stringify(result)).not.toContain('member-unbound')
  })

  it('never falls back to the global legacy projection when an explicit canonical tenant is missing', async () => {
    const db = firestore({
      users: { legacy: { name: 'legacy user' } },
    })

    await expect(buildFirebaseConsoleSnapshot(db, 'missing-tenant')).rejects.toThrow('CANONICAL_TENANT_UNAVAILABLE')
  })

  it.each([
    ['inactive', { tenant_id: 'tenant-a', status: 'inactive' }],
    ['stored tenant mismatch', { tenant_id: 'tenant-b', status: 'active' }],
  ])('fails closed when the canonical tenant is %s', async (_label, tenant) => {
    const db = firestore({ tenants: { 'tenant-a': tenant } })

    await expect(buildCanonicalConsoleSnapshot(db, 'tenant-a')).rejects.toThrow('TENANT_BINDING')
  })

  it('fails closed when a tenant child canonical ID does not match its path', async () => {
    const db = firestore({
      ...activeTenant(),
      'tenants/tenant-a/people': {
        'person-path': { tenant_id: 'tenant-a', person_id: 'person-other' },
      },
    })

    await expect(buildCanonicalConsoleSnapshot(db, 'tenant-a')).rejects.toThrow('PERSON_PATH_BINDING')
  })

  it.each([
    ['tenant scope', { tenant_id: 'tenant-b', repair_item_id: 'item-a', repair_id: 'repair-a' }, 'REPAIR_ITEM_TENANT_SCOPE'],
    ['parent binding', { tenant_id: 'tenant-a', repair_item_id: 'item-a', repair_id: 'repair-other' }, 'REPAIR_ITEM_PARENT_BINDING'],
  ])('fails closed when nested repair evidence has an invalid %s', async (_label, item, errorCode) => {
    const db = firestore({
      ...activeTenant(),
      'tenants/tenant-a/repairs': {
        'repair-a': { tenant_id: 'tenant-a', repair_id: 'repair-a' },
      },
      'tenants/tenant-a/repairs/repair-a/items': {
        'item-a': item,
      },
    })

    await expect(buildCanonicalConsoleSnapshot(db, 'tenant-a')).rejects.toThrow(errorCode)
  })

  it('fails closed when a repair-station private profile is not the canonical contact document', async () => {
    const db = firestore({
      ...activeTenant(),
      'tenants/tenant-a/repairStations': {
        'station-a': { tenant_id: 'tenant-a', repair_station_id: 'station-a' },
      },
      'tenants/tenant-a/repairStations/station-a/privateProfile': {
        alternate: { tenant_id: 'tenant-a', repair_station_id: 'station-a' },
      },
    })

    await expect(buildCanonicalConsoleSnapshot(db, 'tenant-a')).rejects.toThrow('REPAIR_STATION_PROFILE_PATH_BINDING')
  })
})

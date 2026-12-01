import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProductOperationsRepository } from './data/productOperationsRepository'
import { demoResearchAnalysisFixture } from './data/demoResearchAnalysisFixture'
const mocks = vi.hoisted(() => ({ state: null as any, effects: [] as Array<() => () => void>, focus: undefined as (() => void) | undefined, clearInterval: vi.fn(), removeListener: vi.fn() }))
vi.mock('react', () => ({
  useState: (initial: unknown) => [mocks.state ?? initial, (value: unknown) => { mocks.state = value }],
  useEffect: (effect: () => () => void) => { mocks.effects.push(effect) },
}))
vi.mock('./ExperimentalRepairAnalysis', () => ({ ExperimentalRepairAnalysis: () => null }))
import { ResearchAnalysisBoundary } from './ResearchAnalysisBoundary'
import { ExperimentalRepairAnalysis } from './ExperimentalRepairAnalysis'
const repository = (loadResearchAnalysis: () => Promise<unknown>) => ({ researchAnalysisSource: 'managed', loadResearchAnalysis }) as ProductOperationsRepository
beforeEach(() => {
  mocks.state = null; mocks.effects = []; mocks.focus = undefined; vi.clearAllMocks()
  vi.stubGlobal('window', { addEventListener: (_event: string, callback: () => void) => { mocks.focus = callback }, removeEventListener: mocks.removeListener, setInterval: () => 7, clearInterval: mocks.clearInterval })
  vi.stubGlobal('document', { visibilityState: 'visible' })
})
afterEach(() => vi.unstubAllGlobals())
describe('research analysis display lifecycle', () => {
  it('shows a plain loading/unavailable panel with no static fallback', async () => {
    const repo = repository(async () => undefined)
    expect(ResearchAnalysisBoundary({ repository: repo, tenantId: 'tenant-a' }).type).toBe('section')
    const cleanup = mocks.effects[0]()
    await vi.waitFor(() => expect(mocks.state.view).toEqual({ status: 'unavailable', reason: 'missing' }))
    expect(ResearchAnalysisBoundary({ repository: repo, tenantId: 'tenant-a' }).type).toBe('section')
    cleanup(); expect(mocks.clearInterval).toHaveBeenCalledWith(7); expect(mocks.removeListener).toHaveBeenCalled()
  })
  it('cannot render the preceding tenant ready view even before the new tenant effect runs', () => {
    mocks.state = { tenantId: 'tenant-a', view: { status: 'ready', tenantId: 'tenant-a', fixture: false, evidence: demoResearchAnalysisFixture('tenant-a').artifact.evidence } }
    const repo = repository(async () => null)
    expect(ResearchAnalysisBoundary({ repository: repo, tenantId: 'tenant-a' }).type).toBe(ExperimentalRepairAnalysis)
    expect(ResearchAnalysisBoundary({ repository: repo, tenantId: 'tenant-b' }).type).toBe('section')
  })
  it('drops a slow preceding response after focus starts a newer validity request', async () => {
    let resolveOld!: (value: unknown) => void
    const load = vi.fn().mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve })).mockResolvedValue({ tenantId: 'tenant-a', status: 'blocked', inventoryVersion: null, datasetSha256: null, artifactIds: [] })
    ResearchAnalysisBoundary({ repository: repository(load), tenantId: 'tenant-a' }); const cleanup = mocks.effects[0]()
    mocks.focus!()
    await vi.waitFor(() => expect(mocks.state.view).toEqual({ status: 'unavailable', reason: 'blocked' }))
    resolveOld(demoResearchAnalysisFixture('tenant-a').projection)
    await Promise.resolve(); await Promise.resolve()
    expect(mocks.state.view).toEqual({ status: 'unavailable', reason: 'blocked' }); cleanup()
  })
  it('removes ready presentation while rechecking and remains unavailable after network failure', async () => {
    const load = vi.fn().mockResolvedValueOnce(null).mockRejectedValue(new Error('offline'))
    ResearchAnalysisBoundary({ repository: repository(load), tenantId: 'tenant-a' }); const cleanup = mocks.effects[0]()
    await vi.waitFor(() => expect(mocks.state.view.status).toBe('unavailable'))
    mocks.state = { tenantId: 'tenant-a', view: { status: 'ready', tenantId: 'tenant-a', fixture: false, evidence: demoResearchAnalysisFixture('tenant-a').artifact.evidence } }
    mocks.focus!(); expect(mocks.state.view.status).toBe('loading')
    await vi.waitFor(() => expect(mocks.state.view).toEqual({ status: 'unavailable', reason: 'request_failed' })); cleanup()
  })
})

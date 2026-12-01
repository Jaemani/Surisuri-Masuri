import { useEffect, useState } from 'react'
import type { ProductOperationsRepository } from './data/productOperationsRepository'
import { registeredManagedResearchArtifacts, resolveResearchAnalysis, type ResearchAnalysisView } from './data/researchAnalysisAdapter'
import { ExperimentalRepairAnalysis } from './ExperimentalRepairAnalysis'

export function ResearchAnalysisBoundary({ repository, tenantId }: { repository: ProductOperationsRepository; tenantId: string }) {
  const [state, setState] = useState<{ tenantId: string; view: ResearchAnalysisView }>({ tenantId, view: { status: 'loading' } })
  useEffect(() => {
    let cancelled = false
    let generation = 0
    async function refresh() {
      const current = ++generation
      setState({ tenantId, view: { status: 'loading' } })
      try {
        let view: ResearchAnalysisView
        if (repository.researchAnalysisSource === 'fixture') {
          // Compile-time boundary: production builds do not bundle the old
          // JSON or acquire fixture authority from a server response.
          if (import.meta.env.VITE_OPERATIONS_SOURCE === 'demo' || import.meta.env.MODE === 'test' || !import.meta.env.PROD && !import.meta.env.VITE_OPERATIONS_SOURCE) {
            const { demoResearchAnalysisFixture } = await import('./data/demoResearchAnalysisFixture')
            const fixture = demoResearchAnalysisFixture(tenantId)
            view = resolveResearchAnalysis({ tenantId, projection: fixture.projection, artifacts: [fixture.artifact], allowFixture: true })
          } else view = { status: 'unavailable', reason: 'unregistered' }
        } else {
          const projection = await repository.loadResearchAnalysis?.()
          view = resolveResearchAnalysis({ tenantId, projection, artifacts: registeredManagedResearchArtifacts })
        }
        if (!cancelled && current === generation) setState({ tenantId, view })
      } catch {
        if (!cancelled && current === generation) setState({ tenantId, view: { status: 'unavailable', reason: 'request_failed' } })
      }
    }
    void refresh()
    const onFocus = () => { void refresh() }
    window.addEventListener('focus', onFocus)
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh() }, 30_000)
    return () => { cancelled = true; generation += 1; window.removeEventListener('focus', onFocus); window.clearInterval(timer) }
  }, [repository, tenantId])
  const view = state.tenantId === tenantId ? state.view : { status: 'loading' as const }
  if (view.status === 'ready' && view.tenantId === tenantId) return <ExperimentalRepairAnalysis evidence={view.evidence} fixture={view.fixture} />
  return <section className="panel repair-analysis" aria-label="연구 분석 자료 상태" aria-live="polite">
    <h2>기존 수리 이력 기반 점검 분석</h2>
    <p>{view.status === 'loading' ? '분석 자료를 확인하고 있습니다.' : '분석 자료를 사용할 수 없습니다. 현재 기관의 유효한 산출물이 확인되면 표시합니다.'}</p>
  </section>
}

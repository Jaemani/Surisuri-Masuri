import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import FirebaseConsoleComposition from './FirebaseConsoleComposition'
import { createProductOperationsRepository, type ProductOperationsRepositorySource } from './data/productOperationsRepository'
import { productConfig } from './productConfig'
import type { TenantOption } from './tenantAccess'
import './brand-tokens.css'
import './styles.css'

document.title = `${productConfig.productName} | ${productConfig.institutionName}`

const source = (import.meta.env.VITE_OPERATIONS_SOURCE
  ?? (import.meta.env.PROD ? 'firebase' : 'demo')) as ProductOperationsRepositorySource

const legacyTenant: TenantOption = {
  tenantId: import.meta.env.VITE_DEFAULT_TENANT_ID
    ?? import.meta.env.CANONICAL_TENANT_ID
    ?? '01a03b5d-d400-76ea-a478-7c676b7ca817',
  displayName: productConfig.institutionName,
  roles: ['tenant_admin'],
}

function ConsoleRoot() {
  if (source === 'firebase') return <FirebaseConsoleComposition />
  return (
    <App
      repository={createProductOperationsRepository(source)}
      tenant={legacyTenant}
    />
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConsoleRoot />
  </StrictMode>,
)

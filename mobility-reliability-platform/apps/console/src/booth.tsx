import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { DemoOperationsRepository } from './data/productOperationsRepository'
import { productConfig } from './productConfig'
import './styles.css'

// Separate public entry: no Firebase composition, credentials, or production API.
const repository = new DemoOperationsRepository()
document.title = `${productConfig.productName} | ${productConfig.institutionName}`
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App repository={repository} tenant={{
      tenantId: 'booth-only',
      displayName: productConfig.institutionName,
      roles: ['tenant_admin'],
    }} />
  </StrictMode>,
)

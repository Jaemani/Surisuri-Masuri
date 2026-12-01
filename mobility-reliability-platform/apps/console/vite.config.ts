import { readFileSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { buildFirebaseConsoleSnapshot } from './firebaseConsoleProjection'

const localFirebasePlugin = (credentialFile: string | undefined, canonicalTenantId: string | undefined): Plugin => ({
  name: 'local-firebase-console-projection',
  configureServer(server) {
    let cached: { expiresAt: number; value: unknown } | undefined
    let pending: Promise<unknown> | undefined

    server.middlewares.use('/api/local-firebase-snapshot', async (request, response) => {
      const remoteAddress = request.socket.remoteAddress ?? ''
      if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remoteAddress)) {
        response.statusCode = 403
        response.end('Local access only')
        return
      }
      if (request.method !== 'GET') {
        response.statusCode = 405
        response.end('Method not allowed')
        return
      }
      if (!credentialFile) {
        response.statusCode = 503
        response.end('Firebase credential is not configured')
        return
      }

      try {
        const now = Date.now()
        if (!cached || cached.expiresAt <= now) {
          pending ??= (async () => {
            const path = isAbsolute(credentialFile) ? credentialFile : resolve(process.cwd(), credentialFile)
            const serviceAccount = JSON.parse(readFileSync(path, 'utf8'))
            const app = getApps().find((candidate) => candidate.name === 'console-local-firebase')
              ?? initializeApp({ credential: cert(serviceAccount), projectId: serviceAccount.project_id }, 'console-local-firebase')
            return buildFirebaseConsoleSnapshot(getFirestore(app), canonicalTenantId)
          })()
          const value = await pending
          cached = { expiresAt: now + 30_000, value }
          pending = undefined
        }
        response.statusCode = 200
        response.setHeader('Content-Type', 'application/json; charset=utf-8')
        response.setHeader('Cache-Control', 'no-store')
        response.end(JSON.stringify(cached.value))
      } catch (error) {
        pending = undefined
        server.config.logger.error(error instanceof Error ? error.message : 'Firebase projection failed')
        response.statusCode = 500
        response.end('Firebase projection failed')
      }
    })
  },
})

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    server: { port: 4173, host: '0.0.0.0' },
    plugins: [localFirebasePlugin(env.GOOGLE_APPLICATION_CREDENTIALS, env.CANONICAL_TENANT_ID)],
  }
})

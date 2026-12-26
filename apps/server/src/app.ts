import { type Context, Hono } from 'hono'
import type { Env } from './env'
import { createApi } from './http/api'
import { createOAuthRoutes } from './http/oauth'
import { forwardedClient } from './http/client-ip'
import { allowedOrigins, securityHeaders } from './http/security'
import type { AppEnv, Platform } from './http/types'
import { AppError } from './lib/errors'
import { handleMcp } from './mcp/http'
import type { Services } from './services'

/** Without a platform-specific resolver, trust X-Forwarded-For only when configured to. */
function defaultClientIp(env: Env) {
  return (c: Parameters<NonNullable<Platform['clientIp']>>[0]) =>
    forwardedClient(c.req.header('x-forwarded-for'), env.trustProxy) || 'unknown'
}

export function createApp(env: Env, services: Services, platform: Platform = {}) {
  const resolveClientIp = platform.clientIp ?? defaultClientIp(env)
  const app = new Hono<AppEnv>()
  app.use('*', async (c, next) => {
    c.set('services', services)
    c.set('config', env)
    c.set('actor', null)
    c.set('clientIp', resolveClientIp(c))
    await next()
  })

  app.use('*', async (c, next) => {
    await next()
    const headers = securityHeaders(allowedOrigins(env, c.req.url), env.secureCookies)
    for (const [name, value] of Object.entries(headers)) if (!c.res.headers.has(name)) c.res.headers.set(name, value)
  })

  app.onError((error, c) => {
    if (error instanceof AppError) {
      return c.json({ error: { code: error.code, message: error.message, details: error.details } }, error.status, error.headers)
    }
    console.error('[http] unhandled error', error)
    return c.json({ error: { code: 'internal', message: 'Something went wrong' } }, 500)
  })

  app.get('/healthz', (c) => c.json({ ok: true }))
  // An uninstalled copy only tells visitors so (see AccountService.uninstall); the web app shows how to finish.
  app.use('*', async (c, next) => {
    // The path as routed, decoded: `/%61pi/auth/claim` is routed as `/api/auth/claim`.
    const path = c.req.path
    const api = path === '/mcp' || path.startsWith('/api/') || path.startsWith('/.well-known/') || /^\/oauth\/(?:register|token|revoke)$/.test(path)
    // The installer's request still gets through: it deletes the backups an uninstall kept.
    if (!api || path === '/api/auth/session' || path === '/api/uninstall') return next()
    if (!(await services.accounts.uninstalled())) return next()
    return c.json({ error: { code: 'uninstalled', message: 'This copy of Orqevio was uninstalled' } }, 410)
  })
  app.route('/', createOAuthRoutes())
  app.route('/api', createApi(env))
  app.all('/mcp', handleMcp)
  // `/.well-known/` is for the server, not the web app: an unknown address there is a 404, not
  // the app's page with a 200 (a client probing `/.well-known/openid-configuration` would take it as one).
  const notFound = (c: Context) => c.json({ error: { code: 'not_found', message: 'Not found' } }, 404)
  app.all('/.well-known/*', notFound)

  platform.web?.(app)

  app.notFound(notFound)
  return app
}

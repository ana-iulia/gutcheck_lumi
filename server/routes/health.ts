import { Hono } from 'hono'

// Deploy smoke check: GET /api/health should return ok before any demo.
export const healthRoute = new Hono().get('/health', (c) =>
  c.json({ ok: true, service: 'gutcheck-api' }),
)

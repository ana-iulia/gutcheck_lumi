import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { healthRoute } from './routes/health'
import { saveLogRoute } from './routes/save-log'

// One small Node server for Railway. It serves the built frontend from
// dist/ and every API route under /api. Add new routes in server/routes/,
// one file per concern.
const app = new Hono()

app.route('/api', healthRoute)
app.route('/api', saveLogRoute)

// Static frontend with SPA fallback: unknown paths get index.html.
app.use('*', serveStatic({ root: './dist' }))
app.get('*', serveStatic({ path: './dist/index.html' }))

const port = Number(process.env.PORT) || 3000
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`gutcheck listening on port ${info.port}`)
})

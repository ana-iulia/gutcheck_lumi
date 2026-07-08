import type { VercelRequest, VercelResponse } from '@vercel/node'

// Deploy smoke check: GET /api/health should return ok before any demo.
export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.status(200).json({ ok: true, service: 'gutcheck-api' })
}

import { verifyToken } from '@clerk/backend'
import type { VercelRequest } from '@vercel/node'

/**
 * Resolve the Clerk user id from the Authorization: Bearer token.
 * Returns null when the request is not authenticated.
 * Every api/ endpoint that touches user data must call this and filter
 * every query by the returned id.
 */
export async function requireUserId(req: VercelRequest): Promise<string | null> {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) return null
  try {
    const claims = await verifyToken(header.slice('Bearer '.length), {
      secretKey: process.env.CLERK_SECRET_KEY ?? '',
    })
    return claims.sub ?? null
  } catch {
    return null
  }
}

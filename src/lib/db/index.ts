import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

// Server-side only. api/ functions import this; client code never does.
// prepare: false is required because Supabase's pooled connection string
// (port 6543) runs in transaction mode and cannot use prepared statements.
const client = postgres(process.env.DATABASE_URL ?? '', { prepare: false })

export const db = drizzle(client, { schema })

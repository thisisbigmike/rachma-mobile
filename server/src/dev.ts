// Local development server: loads .env.local and serves the API on port 8787.
import { serve } from '@hono/node-server'
import { app } from './app.js'

try {
  process.loadEnvFile('.env.local')
} catch {
  // No local env file; use what the shell exported.
}
serve({ fetch: app.fetch, port: 8787 }, (info) => console.log(`Tally API on http://localhost:${info.port}`))

import { createRequire } from 'node:module'
import backend from '../../server/app.js'

// Resolve the CommonJS server and its dependencies from the sibling server
// package. Vercel's project root is client/, but the build includes the repo.
const serverRequire = createRequire(new URL('../../server/package.json', import.meta.url))
const { createApp } = backend
const mongoose = serverRequire('mongoose')

let databaseConnection
let app

async function connectDatabase() {
  if (!databaseConnection) {
    databaseConnection = mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 5_000,
      maxPoolSize: 5,
    }).catch((error) => {
      databaseConnection = undefined
      throw error
    })
  }
  return databaseConnection
}

export default async function handler(req, res) {
  if (!process.env.MONGO_URI || process.env.AI_PROVIDER !== 'deepseek' || !process.env.DEEPSEEK_API_KEY) {
    return res.status(503).json({
      error: { code: 'service_unavailable', message: 'Server configuration is incomplete.' },
    })
  }

  try {
    await connectDatabase()
    app ??= createApp({
      // Vercel serves the static client separately; this function owns only
      // the API routes and therefore does not use the private Docker login.
      environment: 'development',
      auth: {},
      clientOrigin: process.env.CLIENT_ORIGIN || 'https://text-to-learn-seven.vercel.app',
      timeouts: { outlineMs: 90_000, bulkMs: 270_000 },
    })
    return app(req, res)
  } catch (error) {
    console.error(`[vercel api] database setup failed: ${error?.name || 'Error'}${error?.code ? ` (${error.code})` : ''}`)
    return res.status(503).json({
      error: { code: 'service_unavailable', message: 'The database is currently unavailable.' },
    })
  }
}

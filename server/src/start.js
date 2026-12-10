import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { connect, localUri } from './models.js'
import { application } from './app.js'
try {
  await connect(process.env.MONGODB_URI || localUri)
  const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url))
  const app = application({
    clientDir: existsSync(dist + 'index.html') ? dist : undefined,
    trustedProxyIp: process.env.TRUSTED_PROXY_IP,
    secret: process.env.SESSION_SECRET,
    origin: process.env.APP_ORIGIN || 'http://localhost:5173',
    production: process.env.NODE_ENV === 'production',
  })
  const server = app.listen(Number(process.env.PORT || 3000), '127.0.0.1', () =>
    console.log('IncidentOps API listening on loopback'),
  )
  for (const signal of ['SIGTERM', 'SIGINT'])
    process.once(signal, () =>
      server.close(async () => {
        await mongoose.disconnect()
        process.exit(0)
      }),
    )
} catch {
  console.error('Startup failed. Check replica set and server configuration.')
  process.exit(1)
}

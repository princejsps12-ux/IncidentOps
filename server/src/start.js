import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { connect, localUri } from './models.js'
import { application } from './app.js'
try {
  const production = process.env.NODE_ENV === 'production'
  const renderIngress =
    production &&
    process.env.RENDER === 'true' &&
    process.env.RENDER_SERVICE_TYPE === 'web'
  const mongoUri = process.env.MONGODB_URI
  const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url))
  const clientDir = existsSync(dist + 'index.html') ? dist : undefined
  if (production && (!mongoUri || !clientDir))
    throw Error('Production requires MongoDB and a built client')
  await connect(mongoUri || localUri)
  const app = application({
    clientDir,
    trustedProxyIp: process.env.TRUSTED_PROXY_IP,
    trustRenderProxy: renderIngress,
    secret: process.env.SESSION_SECRET,
    origin:
      process.env.APP_ORIGIN ||
      (renderIngress ? process.env.RENDER_EXTERNAL_URL : undefined),
    production,
  })
  const server = app.listen(
    Number(process.env.PORT || 3000),
    renderIngress ? '0.0.0.0' : '127.0.0.1',
    () => console.log('IncidentOps API ready'),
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

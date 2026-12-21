import express from 'express'
import { connect } from './db.js'
import { createApp } from './app.js'

const port = Number(process.env.PORT || 4000)
const db = await connect().catch(() => {
  console.error(
    'Cannot open database. Check MongoDB, MONGODB_URI and index permissions.',
  )
  process.exit(1)
})
const app = createApp(db.items)
const server = app.listen(port, '127.0.0.1')
if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite')
  const vite = await createServer({
    server: { middlewareMode: true, hmr: { server } },
  })
  app.use(vite.middlewares)
} else {
  app.use(express.static('dist'))
}
console.log('Relay running at http://127.0.0.1:' + port)
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    server.close()
    await db.close()
    process.exit(0)
  })
}

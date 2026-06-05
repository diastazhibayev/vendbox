import { buildApp } from './app.js'

const port = parseInt(process.env.PORT ?? '3000', 10)
const host = '0.0.0.0'

async function start() {
  const app = await buildApp()

  try {
    await app.listen({ port, host })
    console.log(`Server listening on http://${host}:${port}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

start()

import { createServer } from 'node:http'
import app from './app.js'
import { env } from './config/env.js'
import { disconnectPrisma } from './shared/prisma.js'

const server = createServer(app)

let isShuttingDown = false

server.on('error', (error) => {
  console.error('Backend server error:', error)
  process.exitCode = 1
})

server.listen(env.PORT, env.HOST, () => {
  console.log(
    `Backend server listening on http://${env.HOST}:${env.PORT}`,
  )
})

const shutdown = (signal: 'SIGINT' | 'SIGTERM') => {
  if (isShuttingDown) {
    return
  }

  isShuttingDown = true

  console.log(`\n${signal} received. Shutting down backend server...`)

  server.close((error) => {
    void disconnectPrisma().finally(() => {
      if (error) {
        console.error('Error during server shutdown:', error)
        process.exitCode = 1
        return
      }

      console.log('Backend server closed successfully.')
    })
  })
}

process.once('SIGINT', () => shutdown('SIGINT'))
process.once('SIGTERM', () => shutdown('SIGTERM'))

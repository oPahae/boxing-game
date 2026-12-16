import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createGameServer } from './server/gameServer.js'

function gameServerPlugin() {
  const game = createGameServer()
  const attach = (server) => {
    server.middlewares.use((req, res, next) => {
      if ((req.url || '').startsWith('/api/')) game.handleHttp(req, res)
      else next()
    })
    server.httpServer.on('upgrade', (req, socket, head) => {
      if ((req.url || '').startsWith('/ws')) game.handleUpgrade(req, socket, head)
    })
  }
  return {
    name: 'game-server',
    configureServer: attach,
    configurePreviewServer: attach
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), gameServerPlugin()],
  server: { host: true },
  preview: { host: true },
  build: {
    chunkSizeWarningLimit: 1500
  }
})

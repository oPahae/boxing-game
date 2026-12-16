import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createGameServer } from './gameServer.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const port = Number(process.env.PORT) || 3000
const game = createGameServer()
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
}

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0]
  if (url.startsWith('/api/')) {
    game.handleHttp(req, res)
    return
  }
  let file = path.normalize(path.join(root, url === '/' ? 'index.html' : url))
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(root, 'index.html')
  }
  if (!fs.existsSync(file)) {
    res.statusCode = 404
    res.end('Lancez npm run build avant npm start')
    return
  }
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream')
  fs.createReadStream(file).pipe(res)
})

server.on('upgrade', (req, socket, head) => {
  if ((req.url || '').startsWith('/ws')) game.handleUpgrade(req, socket, head)
  else socket.destroy()
})

server.listen(port, '0.0.0.0', () => {
  console.log('Iron Ring : http://localhost:' + port)
})

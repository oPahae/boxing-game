import { WebSocketServer } from 'ws'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const dataDir = path.join(dir, 'data')
const dataFile = path.join(dataDir, 'users.json')
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const RELAY = new Set(['s', 'p', 'h', 'r', 'v'])

function loadDb() {
  try {
    const raw = JSON.parse(fs.readFileSync(dataFile, 'utf8'))
    return { users: raw.users || {}, sessions: raw.sessions || {} }
  } catch (e) {
    return { users: {}, sessions: {} }
  }
}

function saveDb(db) {
  fs.mkdirSync(dataDir, { recursive: true })
  const tmp = dataFile + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(db))
  fs.renameSync(tmp, dataFile)
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 32).toString('hex')
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', (c) => {
      body += c
      if (body.length > 4096) {
        req.destroy()
        reject(new Error('too large'))
      }
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'))
      } catch (e) {
        reject(e)
      }
    })
    req.on('error', reject)
  })
}

function reply(res, status, obj) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(obj))
}

export function createGameServer() {
  const db = loadDb()
  const rooms = new Map()
  const hits = new Map()
  const wss = new WebSocketServer({ noServer: true, maxPayload: 32768 })

  const limited = (req) => {
    const ip = req.socket.remoteAddress || 'x'
    const now = Date.now()
    const entry = hits.get(ip)
    if (!entry || entry.reset < now) {
      hits.set(ip, { count: 1, reset: now + 60000 })
      return false
    }
    entry.count++
    return entry.count > 40
  }

  const sessionUser = (token) => {
    const key = db.sessions[token]
    if (!key || !db.users[key]) return null
    return db.users[key].name
  }

  const newSession = (key) => {
    const token = crypto.randomBytes(24).toString('hex')
    db.sessions[token] = key
    saveDb(db)
    return token
  }

  async function handleHttp(req, res) {
    const url = (req.url || '').split('?')[0]
    try {
      if (req.method === 'GET' && url === '/api/me') {
        const token = (req.headers.authorization || '').replace('Bearer ', '')
        const name = sessionUser(token)
        if (!name) return reply(res, 401, { error: 'Session expirée' })
        return reply(res, 200, { username: name })
      }
      if (req.method === 'POST' && url === '/api/logout') {
        const token = (req.headers.authorization || '').replace('Bearer ', '')
        if (db.sessions[token]) {
          delete db.sessions[token]
          saveDb(db)
        }
        return reply(res, 200, { ok: true })
      }
      if (req.method === 'POST' && (url === '/api/register' || url === '/api/login')) {
        if (limited(req)) return reply(res, 429, { error: 'Trop de tentatives, réessayez dans une minute' })
        const body = await readBody(req)
        const username = typeof body.username === 'string' ? body.username.trim() : ''
        const password = typeof body.password === 'string' ? body.password : ''
        if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) {
          return reply(res, 400, { error: 'Pseudo : 3 à 16 caractères (lettres, chiffres, _)' })
        }
        if (password.length < 4 || password.length > 64) {
          return reply(res, 400, { error: 'Mot de passe : 4 caractères minimum' })
        }
        const key = username.toLowerCase()
        if (url === '/api/register') {
          if (db.users[key]) return reply(res, 409, { error: 'Ce pseudo est déjà pris' })
          const salt = crypto.randomBytes(16).toString('hex')
          db.users[key] = { name: username, salt, hash: hashPassword(password, salt), created: Date.now() }
          const token = newSession(key)
          return reply(res, 200, { username, token })
        }
        const user = db.users[key]
        if (!user) return reply(res, 401, { error: 'Pseudo ou mot de passe incorrect' })
        const a = Buffer.from(hashPassword(password, user.salt), 'hex')
        const b = Buffer.from(user.hash, 'hex')
        if (!crypto.timingSafeEqual(a, b)) return reply(res, 401, { error: 'Pseudo ou mot de passe incorrect' })
        const token = newSession(key)
        return reply(res, 200, { username: user.name, token })
      }
      return reply(res, 404, { error: 'Introuvable' })
    } catch (e) {
      return reply(res, 400, { error: 'Requête invalide' })
    }
  }

  const send = (ws, obj) => {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj))
  }

  const other = (ws) => {
    const room = ws.room
    if (!room) return null
    return room.host === ws ? room.guest : room.host
  }

  const leave = (ws) => {
    const room = ws.room
    if (!room) return
    const o = other(ws)
    if (o) {
      send(o, { t: 'left' })
      o.room = null
    }
    rooms.delete(room.code)
    ws.room = null
  }

  const makeCode = () => {
    for (let n = 0; n < 50; n++) {
      let code = ''
      for (let i = 0; i < 5; i++) code += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]
      if (!rooms.has(code)) return code
    }
    return null
  }

  const startMatch = (room) => {
    room.ready = new Set()
    room.rematch = new Set()
    send(room.host, { t: 'start', side: 0, opponent: room.guest.user })
    send(room.guest, { t: 'start', side: 1, opponent: room.host.user })
  }

  wss.on('connection', (ws) => {
    ws.alive = true
    ws.room = null
    ws.on('pong', () => {
      ws.alive = true
    })
    ws.on('message', (data) => {
      let m
      try {
        m = JSON.parse(data.toString())
      } catch (e) {
        return
      }
      if (!m || typeof m.t !== 'string') return
      if (RELAY.has(m.t)) {
        const o = other(ws)
        if (o && ws.room.started) send(o, m)
        return
      }
      if (m.t === 'create') {
        leave(ws)
        const code = makeCode()
        if (!code) return send(ws, { t: 'error', msg: 'Impossible de créer la partie' })
        const room = { code, host: ws, guest: null, ready: new Set(), rematch: new Set(), started: false }
        rooms.set(code, room)
        ws.room = room
        send(ws, { t: 'created', code })
      } else if (m.t === 'join') {
        const code = typeof m.code === 'string' ? m.code.trim().toUpperCase() : ''
        const room = rooms.get(code)
        if (!room) return send(ws, { t: 'error', msg: 'Code invalide' })
        if (room.host === ws) return send(ws, { t: 'error', msg: 'Vous ne pouvez pas rejoindre votre propre partie' })
        if (room.guest) return send(ws, { t: 'error', msg: 'Cette partie est complète' })
        leave(ws)
        room.guest = ws
        room.started = true
        ws.room = room
        startMatch(room)
      } else if (m.t === 'ready') {
        const room = ws.room
        if (!room || !room.guest) return
        room.ready.add(ws)
        if (room.ready.size === 2) {
          send(room.host, { t: 'go' })
          send(room.guest, { t: 'go' })
        }
      } else if (m.t === 'rematch') {
        const room = ws.room
        if (!room || !room.guest) return
        room.rematch.add(ws)
        if (room.rematch.size === 2) startMatch(room)
      } else if (m.t === 'leave') {
        leave(ws)
      }
    })
    ws.on('close', () => leave(ws))
    ws.on('error', () => leave(ws))
  })

  const timer = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (!ws.alive) return ws.terminate()
      ws.alive = false
      ws.ping()
    })
  }, 30000)
  timer.unref()

  function handleUpgrade(req, socket, head) {
    const url = new URL(req.url, 'http://localhost')
    const name = sessionUser(url.searchParams.get('token') || '')
    if (!name) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n')
      socket.destroy()
      return
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.user = name
      wss.emit('connection', ws, req)
    })
  }

  return { handleHttp, handleUpgrade }
}

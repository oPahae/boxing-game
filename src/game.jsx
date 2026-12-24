import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { CFG } from './constants.jsx'
import { Fighter, applyRing, separate, testHit, applyHit, events } from './combat.jsx'
import { createArena } from './arena.jsx'
import { createOpponentRig, createViewModel } from './boxer.jsx'
import { OpponentAI } from './opponentAI.jsx'
import { GameAudio } from './audio.jsx'

const P = CFG.fighter

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v
}

function glowTexture() {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.35, 'rgba(255,220,180,0.55)')
  grad.addColorStop(1, 'rgba(255,200,150,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

export class GameEngine {
  constructor(mount, ui) {
    this.mount = mount
    this.ui = ui
    this.disposed = false
    this.mode = 'menu'
    this.settings = { sensitivity: 1, volume: 0.7, quality: 'medium', shadows: true, shake: 1, difficulty: 'normal', crowd: 0.3 }
    this.keys = {}
    this.time = 0
    this.hitStop = 0
    this.shake = 0
    this.matchTime = 0
    this.reported = false
    this.walkPhase = 0
    this.bobX = 0
    this.bobY = 0
    this.vig = 0
    this.hd = { pHp: 1, pHpG: 1, pSt: 1, oHp: 1, oHpG: 1, oSt: 1, pTier: -1, oTier: -1, txt: {}, kind: -1 }
    this.tmpA = new THREE.Vector3()
    this.tmpB = new THREE.Vector3()
    this.tmpHit = new THREE.Vector3()
    this.frameCount = 0
    this.online = false
    this.net = null
    this.frozen = false
    this.menuOpen = false
    this.remoteSnap = null
    this.sendT = 0
    this.side = 0
    this.hitMark = 0
    this.hitKind = 1
    this.oFlash = 0
    this.pFlash = 0

    this.canvas = document.createElement('canvas')
    this.canvas.className = 'block w-full h-full'
    mount.appendChild(this.canvas)
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x020204)
    this.scene.fog = new THREE.FogExp2(0x05060b, 0.03)
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.05, 90)
    this.camera.rotation.order = 'YXZ'
    this.scene.add(this.camera)

    this.arena = createArena(this.scene)
    this.opRig = createOpponentRig()
    this.scene.add(this.opRig.root)
    this.view = createViewModel()
    this.camera.add(this.view.group)
    this.view.group.visible = false

    this.player = new Fighter('player')
    this.opponent = new Fighter('opponent')
    this.ai = new OpponentAI(this.opponent, this.player)

    this.glowTex = glowTexture()
    this.fx = []
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.glowTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0
      })
      const sp = new THREE.Sprite(mat)
      sp.visible = false
      this.scene.add(sp)
      this.fx.push({ sprite: sp, life: 0, max: 0.3, size: 0.4 })
    }

    this.audio = new GameAudio()
    this.resetFight()
    this.opRig.root.updateMatrixWorld(true)

    this.onResize = () => this.resize()
    this.onKeyDown = (e) => this.keyDown(e)
    this.onKeyUp = (e) => this.keyUp(e)
    this.onMouseMove = (e) => this.mouseMove(e)
    this.onMouseDown = (e) => this.mouseDown(e)
    this.onContext = (e) => {
      if (this.mode !== 'menu') e.preventDefault()
    }
    this.onLockChange = () => {
      if (document.pointerLockElement !== this.canvas && this.mode === 'playing' && !this.menuOpen) this.pause()
    }
    this.onLockError = () => {
      if (this.mode === 'playing' && !this.menuOpen) this.pause()
    }
    this.onVisibility = () => {
      if (document.hidden && this.mode === 'playing' && !this.menuOpen) this.pause()
    }
    this.inApp = navigator.userAgent.includes('IronRingApp')
    if (this.inApp) this.bindApp()
    window.addEventListener('resize', this.onResize)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('mousemove', this.onMouseMove)
    window.addEventListener('mousedown', this.onMouseDown)
    window.addEventListener('contextmenu', this.onContext)
    document.addEventListener('pointerlockchange', this.onLockChange)
    document.addEventListener('pointerlockerror', this.onLockError)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.resize()
  }

  bindApp() {
    const active = () => this.mode === 'playing' && !this.menuOpen
    window.ironRing = {
      move: (x, z) => {
        if (!active()) return
        Object.assign(this.keys, { q: x < -0.35, d: x > 0.35, z: z > 0.35, s: z < -0.35 })
      },
      guard: (on) => { if (active()) this.keys.Shift = on },
      run: (on) => { if (active()) this.keys[' '] = on },
      punch: (side) => { if (active() && !this.frozen) this.player.tryPunch(side) },
      pause: () => this.pause()
    }
    let id = null
    let x = 0
    let y = 0
    this.canvas.style.touchAction = 'none'
    this.canvas.addEventListener('pointerdown', (e) => {
      if (id !== null) return
      id = e.pointerId
      x = e.clientX
      y = e.clientY
      this.canvas.setPointerCapture(id)
    })
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return
      const dx = e.clientX - x
      const dy = e.clientY - y
      x = e.clientX
      y = e.clientY
      if (!active() || this.player.ko) return
      const s = 0.006 * this.settings.sensitivity
      this.player.yaw -= dx * s
      this.player.pitch = clamp(this.player.pitch - dy * s, -1.2, 1.2)
    })
    const end = (e) => { if (e.pointerId === id) id = null }
    this.canvas.addEventListener('pointerup', end)
    this.canvas.addEventListener('pointercancel', end)
  }

  applySettings(s) {
    this.settings = { ...this.settings, ...s }
    const dpr = window.devicePixelRatio || 1
    const q = this.settings.quality
    const ratio = q === 'low' ? Math.min(dpr, 1) * 0.75 : q === 'medium' ? Math.min(dpr, 1.25) : Math.min(dpr, 1.75)
    this.renderer.setPixelRatio(ratio)
    this.resize()
    const shadows = !!this.settings.shadows
    if (this.renderer.shadowMap.enabled !== shadows) {
      this.renderer.shadowMap.enabled = shadows
      this.scene.traverse((o) => {
        if (o.material) {
          const list = Array.isArray(o.material) ? o.material : [o.material]
          list.forEach((m) => {
            m.needsUpdate = true
          })
        }
      })
    }
    this.arena.setQuality(q, shadows)
    this.opRig.setShadows(shadows)
    this.audio.setVolume(this.settings.volume)
    this.ai.setDifficulty(this.settings.difficulty)
    this.audio.setCrowd(this.settings.crowd)
  }

  resize() {
    const w = window.innerWidth
    const h = window.innerHeight
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  resetFight() {
    const sp = this.online && this.side === 1 ? -1 : 1
    this.player.reset(0, 1.7 * sp, sp === 1 ? 0 : Math.PI)
    this.opponent.reset(0, -1.7 * sp, sp === 1 ? Math.PI : 0)
    this.remoteSnap = null
    this.sendT = 0
    this.hitMark = 0
    this.oFlash = 0
    this.pFlash = 0
    this.ai.reset()
    this.arena.ropes.reset()
    events.length = 0
    this.matchTime = 0
    this.reported = false
    this.hitStop = 0
    this.shake = 0
    this.vig = 0
    this.walkPhase = 0
    this.keys = {}
    this.hd.pHpG = 1
    this.hd.oHpG = 1
    this.fx.forEach((f) => {
      f.life = 0
      f.sprite.visible = false
    })
  }

  startLoop() {
    this.last = performance.now()
    const loop = (now) => {
      if (this.disposed) return
      this.raf = requestAnimationFrame(loop)
      let dt = (now - this.last) / 1000
      this.last = now
      if (!(dt > 0)) dt = 0.0001
      dt = Math.min(dt, CFG.maxDelta)
      this.frame(dt)
    }
    this.raf = requestAnimationFrame(loop)
  }

  lock() {
    if (this.inApp) return
    try {
      const r = this.canvas.requestPointerLock()
      if (r && r.catch) r.catch(() => {})
    } catch (e) {
      return
    }
  }

  unlock() {
    try {
      if (document.pointerLockElement) document.exitPointerLock()
    } catch (e) {
      return
    }
  }

  startFight() {
    this.online = false
    this.net = null
    this.frozen = false
    this.menuOpen = false
    this.audio.init()
    this.resetFight()
    this.mode = 'playing'
    this.view.group.visible = true
    this.lock()
    this.audio.resume()
    this.audio.bell(3)
  }

  beginOnline(net, side) {
    this.audio.init()
    this.online = true
    this.net = net
    this.side = side
    this.resetFight()
    this.frozen = true
    this.menuOpen = false
    this.mode = 'playing'
    this.view.group.visible = true
    this.lock()
    this.audio.resume()
  }

  onlineGo() {
    if (!this.online || !this.frozen) return
    this.frozen = false
    this.audio.bell(3)
  }

  buildResult(won, forfeit) {
    const s = this.player.stats
    return {
      won,
      forfeit: !!forfeit,
      thrown: s.thrown,
      landed: s.landed,
      accuracy: s.thrown > 0 ? (s.landed / s.thrown) * 100 : 0,
      damage: s.damage,
      counters: s.counters,
      duration: this.matchTime
    }
  }

  opponentLeft() {
    if (!this.online || this.reported) return
    if (this.mode !== 'playing' && this.mode !== 'ended') return
    this.reported = true
    this.mode = 'ended'
    this.frozen = false
    this.unlock()
    this.ui.onEnd(this.buildResult(true, true))
  }

  handleNet(m) {
    if (!this.online) return
    const pl = this.player
    const op = this.opponent
    if (m.t === 's') {
      this.remoteSnap = m
      return
    }
    if (m.t === 'p') {
      op.startRemotePunch(m.side, m.dur)
      this.audio.swing(m.side === 'right')
      return
    }
    if (m.t === 'h') {
      if (this.mode !== 'playing' || this.frozen || pl.ko || op.ko) return
      if (m.side !== 'left' && m.side !== 'right') return
      if (m.zone !== 'head' && m.zone !== 'torso') return
      if (Math.hypot(op.pos.x - pl.pos.x, op.pos.z - pl.pos.z) > 2.2) return
      op.punch.side = m.side
      op.punch.cfg = CFG.punches[m.side]
      const before = pl.hp
      const ev = applyHit(op, pl, m.zone)
      this.opRig.getGlove(m.side, this.tmpHit)
      this.handleHit(ev, this.tmpHit)
      if (this.net) {
        this.net.send({
          t: 'r',
          side: m.side,
          zone: m.zone,
          dmg: ev.damage,
          dealt: before - pl.hp,
          c: ev.counter ? 1 : 0,
          b: ev.blocked ? 1 : 0,
          ko: pl.ko ? 1 : 0,
          hp: pl.hp
        })
        this.sendSnapshot()
      }
      return
    }
    if (m.t === 'r') {
      const heavy = m.side === 'right'
      pl.stats.landed++
      pl.stats.damage += m.dealt
      if (m.c) pl.stats.counters++
      op.hp = m.hp
      if (m.ko && !op.ko) {
        op.ko = true
        op.alive = false
        op.koT = 0
      }
      const ev = {
        type: m.c ? 'counter' : m.b ? 'block' : 'hit',
        attacker: pl,
        defender: op,
        zone: m.zone,
        damage: m.dmg,
        counter: !!m.c,
        blocked: !!m.b,
        heavy,
        ko: !!m.ko
      }
      op.kick(heavy ? -1 : 1, (heavy ? 2.4 : 1.4) * (m.c ? 2.2 : 1) * (m.b ? 0.4 : 1), m.zone)
      op.hitFlash = 0.4
      this.tmpA.set(op.pos.x, m.zone === 'head' ? 1.6 : 1.2, op.pos.z)
      this.handleHit(ev, this.tmpA)
    }
  }

  sendSnapshot() {
    const pl = this.player
    const r = (v) => Math.round(v * 1000) / 1000
    this.net.send({
      t: 's',
      x: r(pl.pos.x),
      z: r(pl.pos.z),
      yaw: r(pl.yaw),
      pitch: r(pl.pitch),
      g: pl.input.guard ? 1 : 0,
      st: r(pl.st),
      hp: r(pl.hp),
      ko: pl.ko ? 1 : 0
    })
  }

  ropeVisual(f) {
    const R = CFG.ring
    const ax = Math.abs(f.pos.x) - R.contact
    const az = Math.abs(f.pos.z) - R.contact
    if (ax > 0) this.arena.ropes.contact(f.pos.x > 0 ? 0 : 1, f.pos.z, Math.min(ax, R.hard - R.contact))
    if (az > 0) this.arena.ropes.contact(f.pos.z > 0 ? 2 : 3, f.pos.x, Math.min(az, R.hard - R.contact))
  }

  restart() {
    this.startFight()
  }

  resume() {
    if (this.online) {
      if (!this.menuOpen) return
      this.menuOpen = false
      this.keys = {}
      this.lock()
      return
    }
    if (this.mode !== 'paused') return
    this.keys = {}
    this.mode = 'playing'
    this.lock()
    this.audio.resume()
  }

  pause() {
    if (this.mode !== 'playing') return
    if (this.online) {
      if (this.menuOpen) return
      this.menuOpen = true
      this.keys = {}
      this.unlock()
      if (this.ui.onPause) this.ui.onPause()
      return
    }
    this.keys = {}
    this.mode = 'paused'
    this.player.input.mx = 0
    this.player.input.mz = 0
    this.player.input.run = false
    this.player.input.guard = false
    this.unlock()
    this.audio.suspend()
    if (this.ui.onPause) this.ui.onPause()
  }

  toMenu() {
    this.mode = 'menu'
    this.online = false
    this.net = null
    this.frozen = false
    this.menuOpen = false
    this.unlock()
    this.audio.resume()
    this.view.group.visible = false
    this.resetFight()
  }

  keyDown(e) {
    if (this.mode === 'menu') return
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key
    if (k === 'Escape') {
      if (this.mode === 'playing' && !this.menuOpen) this.pause()
      return
    }
    if (this.mode !== 'playing' || this.menuOpen) return
    if (k === ' ' || k === 'Shift' || k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') e.preventDefault()
    this.keys[k] = true
  }

  keyUp(e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key
    this.keys[k] = false
  }

  mouseMove(e) {
    if (this.mode !== 'playing' || this.menuOpen || document.pointerLockElement !== this.canvas) return
    if (this.player.ko) return
    const s = 0.0022 * this.settings.sensitivity
    const dx = clamp(e.movementX || 0, -200, 200)
    const dy = clamp(e.movementY || 0, -200, 200)
    this.player.yaw -= dx * s
    this.player.pitch = clamp(this.player.pitch - dy * s, -1.2, 1.2)
  }

  mouseDown(e) {
    if (this.inApp) return
    if (this.mode !== 'playing' || this.menuOpen || this.frozen || document.pointerLockElement !== this.canvas) return
    if (e.button === 0) this.player.tryPunch('left')
    else if (e.button === 2) this.player.tryPunch('right')
  }

  readInput() {
    const k = this.keys
    const inp = this.player.input
    if (this.player.ko || this.mode !== 'playing' || this.frozen || this.menuOpen) {
      inp.mx = 0
      inp.mz = 0
      inp.run = false
      inp.guard = false
      return
    }
    inp.mz = (k.z || k.ArrowUp ? 1 : 0) - (k.s || k.ArrowDown ? 1 : 0)
    inp.mx = (k.d || k.ArrowRight ? 1 : 0) - (k.q || k.ArrowLeft ? 1 : 0)
    inp.run = !!k[' ']
    inp.guard = !!k.Shift
  }

  spawnFx(pos, size, life, opacity) {
    let slot = this.fx[0]
    for (let i = 0; i < this.fx.length; i++) {
      if (this.fx[i].life <= 0) {
        slot = this.fx[i]
        break
      }
    }
    slot.life = life
    slot.max = life
    slot.size = size
    slot.opacity = opacity
    slot.sprite.position.copy(pos)
    slot.sprite.visible = true
    slot.sprite.material.opacity = opacity
    slot.sprite.scale.setScalar(size * 0.4)
  }

  updateFx(dt) {
    for (let i = 0; i < this.fx.length; i++) {
      const f = this.fx[i]
      if (f.life <= 0) continue
      f.life -= dt
      if (f.life <= 0) {
        f.sprite.visible = false
        continue
      }
      const k = 1 - f.life / f.max
      f.sprite.scale.setScalar(f.size * (0.4 + k * 0.9))
      f.sprite.material.opacity = f.opacity * (1 - k)
    }
  }

  handleHit(ev, glove) {
    const defIsPlayer = ev.defender === this.player
    const amp = this.settings.shake
    if (ev.counter) {
      this.hitStop = CFG.counter.hitStop
      this.shake = Math.max(this.shake, (defIsPlayer ? 1.3 : 0.9) * amp)
      this.spawnFx(glove, 0.9, 0.3, 1)
      this.audio.counter(ev.heavy)
      this.arena.crowd.cheer(0.9)
    } else if (ev.blocked) {
      this.shake = Math.max(this.shake, (defIsPlayer ? 0.25 : 0.12) * amp)
      this.spawnFx(glove, 0.3, 0.15, 0.5)
      this.audio.block(ev.heavy)
    } else {
      this.shake = Math.max(this.shake, (defIsPlayer ? (ev.heavy ? 0.6 : 0.4) : 0.15) * amp)
      this.spawnFx(glove, ev.heavy ? 0.6 : 0.45, 0.2, 0.8)
      this.audio.hit(ev.heavy)
      this.arena.crowd.cheer(ev.heavy ? 0.55 : 0.35)
    }
    if (ev.attacker === this.player) {
      this.hitKind = ev.counter ? 2 : ev.blocked ? 0 : 1
      this.hitMark = 1
      this.oFlash = ev.blocked ? 0.4 : 1
      this.audio.marker(this.hitKind)
    }
    if (defIsPlayer && !ev.blocked) this.pFlash = 1
    if (defIsPlayer && !ev.blocked) this.vig = Math.min(1, this.vig + (ev.counter ? 0.9 : 0.35 + ev.damage * 0.2))
    if (ev.ko) {
      this.audio.ko()
      this.arena.crowd.cheer(1)
      this.shake = Math.max(this.shake, 1.4 * amp)
    }
  }

  simulate(dt) {
    const pl = this.player
    const op = this.opponent
    this.readInput()
    const live = this.mode === 'playing' && !this.frozen
    if (live) this.matchTime += dt
    if (this.online) op.updateRemote(dt, this.remoteSnap)
    if (live || this.mode === 'ended') {
      pl.update(dt)
      if (!this.online) {
        this.ai.update(dt)
        op.update(dt)
      }
      separate(pl, op)
      applyRing(pl, dt, this.arena.ropes)
      if (!this.online) applyRing(op, dt, this.arena.ropes)
      else this.ropeVisual(op)
      separate(pl, op)
    }

    this.updateBody(dt)
    this.opRig.update(op, dt, this.time, op.pitch)
    this.opRig.mats.skin.emissive.setRGB(op.hitFlash * 0.7, 0, 0)
    this.view.update(pl, this.time, this.bobX, this.bobY)
    this.updateCamera(dt)
    this.camera.updateMatrixWorld(true)
    this.opRig.root.updateMatrixWorld(true)

    const matchOver = pl.ko || op.ko
    const order = this.frameCount % 2 === 0 ? [0, 1] : [1, 0]
    for (let n = 0; n < 2; n++) {
      const att = order[n] === 0 ? pl : op
      const def = order[n] === 0 ? op : pl
      const rig = order[n] === 0 ? this.view : this.opRig
      if (this.online && att === op) continue
      const p = att.punch
      if (!p.active) {
        att.hasPrev = false
        continue
      }
      const idx = p.side === 'left' ? 0 : 1
      rig.getGlove(p.side, this.tmpHit)
      if (live && !matchOver && (p.phase === 1 || p.phase === 2) && !p.hit && att.hasPrev && !att.ko && !def.ko) {
        const zone = testHit(att, def, att.prevGlove[idx], this.tmpHit)
        if (zone) {
          if (this.online) {
            p.hit = true
            if (this.net) this.net.send({ t: 'h', side: p.side, zone, id: p.id })
          } else {
            const ev = applyHit(att, def, zone)
            this.handleHit(ev, this.tmpHit)
          }
        }
      }
      att.prevGlove[idx].copy(this.tmpHit)
      att.hasPrev = true
    }

    for (let i = 0; i < events.length; i++) {
      const ev = events[i]
      if (ev.type === 'swing') {
        this.audio.swing(ev.side === 'right')
        if (this.online && this.net && ev.fighter === pl) {
          this.net.send({ t: 'p', side: ev.side, dur: Math.round(pl.punch.duration * 1000) / 1000 })
        }
      } else if (ev.type === 'rope') {
        if (ev.fighter === pl) this.audio.rope(ev.speed)
      }
    }
    events.length = 0

    if (this.online && this.net) {
      this.sendT += dt
      if (this.sendT >= 0.05) {
        this.sendT = 0
        this.sendSnapshot()
      }
    }

    if (live && (pl.ko || op.ko)) this.mode = 'ended'
    if (this.mode === 'ended' && !this.reported) {
      const loser = pl.ko ? pl : op
      if (loser.koT > 2.6) {
        this.reported = true
        this.unlock()
        this.ui.onEnd(this.buildResult(op.ko, false))
      }
    }

    if (live || this.mode === 'ended') {
      if (pl.speed > 0.6 && !pl.ko) this.audio.step(pl.running)
      if (pl.st < 8 && !pl.ko) this.audio.breath(1 - pl.st / 8)
    }
  }

  updateBody(dt) {
    const pl = this.player
    const sf = Math.min(1, pl.speed / 1.5)
    this.walkPhase += pl.speed * dt * (pl.running ? 2.4 : 2.0)
    const amp = pl.running ? 1.9 : 1
    this.bobY = Math.abs(Math.sin(this.walkPhase)) * 0.012 * sf * amp
    this.bobX = Math.sin(this.walkPhase) * 0.01 * sf * amp
  }

  updateCamera(dt) {
    const pl = this.player
    const cam = this.camera
    const fatigue = clamp((10 - pl.st) / 10, 0, 1)
    const breathRate = 0.5 + fatigue * 1.0
    const breath = Math.sin(this.time * breathRate * Math.PI * 2)
    const sf = Math.min(1, pl.speed / 1.5)
    const amp = pl.running ? 1.9 : 1
    let y = P.eyeHeight + Math.sin(this.walkPhase * 2) * 0.022 * sf * amp + breath * 0.004 * (1 + fatigue * 2.5)
    let pitch = pl.pitch + breath * 0.003 * (1 + fatigue * 2) + Math.sin(this.walkPhase * 2) * 0.004 * sf * amp
    let yaw = pl.yaw
    let roll = Math.sin(this.walkPhase) * 0.006 * sf * amp
    let ox = 0
    let oz = 0
    pitch += pl.head.x * 0.12
    yaw += pl.head.y * 0.12
    roll += pl.head.y * 0.1
    if (this.shake > 0.001) {
      const s = this.shake
      ox += (Math.random() - 0.5) * 0.03 * s
      y += (Math.random() - 0.5) * 0.03 * s
      pitch += (Math.random() - 0.5) * 0.03 * s
      yaw += (Math.random() - 0.5) * 0.03 * s
      roll += (Math.random() - 0.5) * 0.04 * s
      this.shake *= Math.exp(-9 * dt)
    }
    if (pl.ko) {
      const k = Math.min(1, pl.koT / 0.9)
      y = P.eyeHeight - 1.3 * k * k
      pitch += k * 0.9
      roll += k * 0.6
      oz += k * 0.3
    }
    cam.position.set(pl.pos.x + ox, y, pl.pos.z + oz)
    cam.rotation.set(pitch, yaw, roll)
  }

  menuCamera() {
    const t = this.time * 0.12
    const r = 5.2
    this.camera.position.set(Math.sin(t) * r, 1.9, Math.cos(t) * r)
    this.camera.lookAt(0, 1.15, 0)
  }

  updateHud(dt) {
    const e = this.ui.hud.current
    if (!e) return
    const d = this.hd
    const pl = this.player
    const op = this.opponent
    const ease = Math.min(1, dt * 12)
    d.pHp += (pl.hp / P.maxHp - d.pHp) * ease
    d.oHp += (op.hp / P.maxHp - d.oHp) * ease
    d.pSt += (pl.st / P.maxSt - d.pSt) * ease
    d.oSt += (op.st / P.maxSt - d.oSt) * ease
    d.pHpG = Math.max(pl.hp / P.maxHp, d.pHpG - dt * 0.3)
    d.oHpG = Math.max(op.hp / P.maxHp, d.oHpG - dt * 0.3)
    const setScale = (el, v) => {
      if (el) el.style.transform = 'scaleX(' + clamp(v, 0, 1).toFixed(4) + ')'
    }
    setScale(e.pHp, d.pHp)
    setScale(e.pHpG, d.pHpG)
    setScale(e.pSt, d.pSt)
    setScale(e.oHp, d.oHp)
    setScale(e.oHpG, d.oHpG)
    setScale(e.oSt, d.oSt)
    const setText = (key, v) => {
      if (d.txt[key] !== v && e[key]) {
        d.txt[key] = v
        e[key].textContent = v
      }
    }
    const hpStr = (v) => Number(v.toFixed(2)).toString()
    setText('pHpTxt', hpStr(pl.hp) + ' / 20')
    setText('oHpTxt', hpStr(op.hp) + ' / 20')
    setText('pStTxt', pl.st.toFixed(1) + ' / 20')
    setText('oStTxt', op.st.toFixed(1) + ' / 20')
    const tier = (st) => (st < 3 ? 2 : st < 6 ? 1 : 0)
    const apply = (el, key, t) => {
      if (!el || d[key] === t) return
      d[key] = t
      el.classList.toggle('bg-sky-400', t === 0)
      el.classList.toggle('bg-amber-400', t === 1)
      el.classList.toggle('bg-orange-500', t === 2)
      el.classList.toggle('animate-pulse', t === 2)
    }
    apply(e.pSt, 'pTier', tier(pl.st))
    apply(e.oSt, 'oTier', tier(op.st))
    this.hitMark = Math.max(0, this.hitMark - dt * 3.2)
    this.oFlash = Math.max(0, this.oFlash - dt * 2.2)
    this.pFlash = Math.max(0, this.pFlash - dt * 2.2)
    if (e.hitmark) {
      e.hitmark.style.opacity = this.hitMark.toFixed(3)
      e.hitmark.style.transform = 'translate(-50%, -50%) scale(' + (1 + (1 - this.hitMark) * 0.5).toFixed(3) + ')'
      if (d.kind !== this.hitKind) {
        d.kind = this.hitKind
        e.hitmark.classList.toggle('text-white', this.hitKind === 1)
        e.hitmark.classList.toggle('text-red-500', this.hitKind === 2)
        e.hitmark.classList.toggle('text-sky-300', this.hitKind === 0)
      }
    }
    if (e.oFlash) e.oFlash.style.opacity = (this.oFlash * 0.85).toFixed(3)
    if (e.pFlash) e.pFlash.style.opacity = (this.pFlash * 0.85).toFixed(3)
    this.vig = Math.max(0, this.vig - dt * 1.6)
    if (e.vignette) e.vignette.style.opacity = this.vig.toFixed(3)
    if (e.fatigue) e.fatigue.style.opacity = (clamp((8 - pl.st) / 8, 0, 1) * 0.55).toFixed(3)
  }

  frame(dt) {
    this.frameCount++
    if (this.mode === 'paused') {
      this.renderer.render(this.scene, this.camera)
      return
    }
    this.time += dt
    if (this.mode === 'menu') {
      this.opponent.yaw += dt * 0.2
      this.opRig.update(this.opponent, dt, this.time, 0)
      this.menuCamera()
      this.arena.update(dt, this.time)
      this.updateFx(dt)
      this.updateHud(dt)
      this.renderer.render(this.scene, this.camera)
      return
    }
    let sdt = dt
    if (this.hitStop > 0) {
      this.hitStop -= dt
      sdt = 0
    }
    if (sdt > 0) {
      this.simulate(sdt)
    } else {
      this.updateCamera(dt)
      this.camera.updateMatrixWorld(true)
    }
    this.arena.update(dt, this.time)
    this.updateFx(dt)
    this.updateHud(dt)
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('mousemove', this.onMouseMove)
    window.removeEventListener('mousedown', this.onMouseDown)
    window.removeEventListener('contextmenu', this.onContext)
    document.removeEventListener('pointerlockchange', this.onLockChange)
    document.removeEventListener('pointerlockerror', this.onLockError)
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.unlock()
    this.arena.dispose()
    this.opRig.dispose()
    this.view.dispose()
    this.fx.forEach((f) => {
      this.scene.remove(f.sprite)
      f.sprite.material.dispose()
    })
    this.glowTex.dispose()
    this.renderer.dispose()
    if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas)
    try {
      if (this.audio.ctx) this.audio.ctx.close()
    } catch (e) {
      return
    }
  }
}

export default function Game({ engineRef, hudRef, settings, onPause, onEnd }) {
  const mountRef = useRef(null)
  const cb = useRef({ onPause, onEnd })
  const settingsRef = useRef(settings)
  cb.current = { onPause, onEnd }
  settingsRef.current = settings

  useEffect(() => {
    const engine = new GameEngine(mountRef.current, {
      hud: hudRef,
      onPause: () => cb.current.onPause(),
      onEnd: (r) => cb.current.onEnd(r)
    })
    engineRef.current = engine
    engine.applySettings(settingsRef.current)
    engine.startLoop()
    return () => {
      engine.dispose()
      engineRef.current = null
    }
  }, [engineRef, hudRef])

  useEffect(() => {
    if (engineRef.current) engineRef.current.applySettings(settings)
  }, [settings, engineRef])

  return <div ref={mountRef} className="absolute inset-0" />
}

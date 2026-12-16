import * as THREE from 'three'
import { CFG, staminaMultiplier } from './constants.jsx'

const P = CFG.fighter
const R = CFG.ring

export const events = []

function easeOut(k) {
  return 1 - Math.pow(1 - k, 3)
}

function easeInOut(k) {
  return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
}

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v
}

export class Fighter {
  constructor(id) {
    this.id = id
    this.pos = new THREE.Vector3()
    this.vel = new THREE.Vector3()
    this.ext = new THREE.Vector3()
    this.input = { mx: 0, mz: 0, run: false, guard: false }
    this.punch = {
      active: false,
      side: 'left',
      cfg: null,
      t: 0,
      duration: 0,
      d: [0, 0, 0, 0, 0],
      hit: false,
      phase: 0,
      k: 0,
      e: 0,
      id: 0
    }
    this.opening = { consumed: false, timer: 0 }
    this.head = { x: 0, y: 0, vx: 0, vy: 0 }
    this.armExt = { left: 0, right: 0 }
    this.stats = { thrown: 0, landed: 0, damage: 0, counters: 0 }
    this.prevGlove = [new THREE.Vector3(), new THREE.Vector3()]
    this.hasPrev = false
    this.reset(0, 0, 0)
  }

  reset(x, z, yaw) {
    this.pos.set(x, 0, z)
    this.vel.set(0, 0, 0)
    this.ext.set(0, 0, 0)
    this.yaw = yaw
    this.pitch = 0
    this.hp = P.maxHp
    this.st = P.maxSt
    this.guard = 0
    this.running = false
    this.runLocked = false
    this.cd = 0
    this.alive = true
    this.ko = false
    this.koT = 0
    this.speed = 0
    this.flinch = 0
    this.hitFlash = 0
    this.ropeHit = 0
    this.inRope = false
    this.twist = 0
    this.input.mx = 0
    this.input.mz = 0
    this.input.run = false
    this.input.guard = false
    const p = this.punch
    p.active = false
    p.t = 0
    p.hit = false
    p.phase = 0
    p.e = 0
    p.id = 0
    this.opening.consumed = false
    this.opening.timer = 0
    this.head.x = 0
    this.head.y = 0
    this.head.vx = 0
    this.head.vy = 0
    this.armExt.left = 0
    this.armExt.right = 0
    this.stats.thrown = 0
    this.stats.landed = 0
    this.stats.damage = 0
    this.stats.counters = 0
    this.hasPrev = false
  }

  guardActive() {
    return this.input.guard && this.guard > 0.6
  }

  isOpen() {
    if (this.opening.consumed) return false
    if (this.punch.active) return !this.punch.hit
    return this.opening.timer > 0
  }

  tryPunch(side) {
    const p = this.punch
    if (!this.alive || this.ko || this.input.guard || p.active || this.cd > 0) return false
    const cfg = CFG.punches[side]
    const mult = staminaMultiplier(this.st)
    this.cd = cfg.cooldown * mult
    const dur = Math.min(cfg.duration * (1 + 0.35 * (mult - 1)), this.cd)
    p.active = true
    p.side = side
    p.cfg = cfg
    p.t = 0
    p.duration = dur
    for (let i = 0; i < 5; i++) p.d[i] = cfg.phases[i] * dur
    p.hit = false
    p.phase = 0
    p.k = 0
    p.id++
    this.st = Math.max(0, this.st - cfg.cost)
    this.stats.thrown++
    this.opening.consumed = false
    this.opening.timer = 0
    this.hasPrev = false
    events.push({ type: 'swing', fighter: this, side, mult })
    return true
  }

  startRemotePunch(side, dur) {
    const p = this.punch
    const cfg = CFG.punches[side]
    if (!cfg) return
    p.active = true
    p.side = side
    p.cfg = cfg
    p.t = 0
    p.duration = clamp(dur, 0.1, 4)
    for (let i = 0; i < 5; i++) p.d[i] = cfg.phases[i] * p.duration
    p.hit = false
    p.phase = 0
    p.k = 0
    p.id++
    this.opening.consumed = false
    this.opening.timer = 0
    this.hasPrev = false
  }

  updateRemote(dt, snap) {
    if (snap) {
      const k = 1 - Math.exp(-14 * dt)
      const dx = (snap.x - this.pos.x) * k
      const dz = (snap.z - this.pos.z) * k
      this.pos.x += dx
      this.pos.z += dz
      const vk = Math.min(1, dt * 10)
      this.vel.x += (dx / dt - this.vel.x) * vk
      this.vel.z += (dz / dt - this.vel.z) * vk
      let dy = snap.yaw - this.yaw
      while (dy > Math.PI) dy -= Math.PI * 2
      while (dy < -Math.PI) dy += Math.PI * 2
      this.yaw += dy * k
      this.pitch += (snap.pitch - this.pitch) * k
      this.input.guard = snap.g === 1
      this.st = snap.st
      this.hp = snap.hp
      if (snap.ko === 1 && !this.ko) {
        this.ko = true
        this.alive = false
        this.koT = 0
      }
    }
    this.speed = Math.hypot(this.vel.x, this.vel.z)
    const gTarget = this.input.guard && !this.ko ? 1 : 0
    const gStep = P.guardRate * dt
    if (this.guard < gTarget) this.guard = Math.min(gTarget, this.guard + gStep)
    else if (this.guard > gTarget) this.guard = Math.max(gTarget, this.guard - gStep)
    this.updatePunch(dt)
    this.updateHead(dt)
    this.flinch = Math.max(0, this.flinch - dt * 2.5)
    this.hitFlash = Math.max(0, this.hitFlash - dt)
    if (this.ko) this.koT += dt
  }

  interrupt() {
    const p = this.punch
    if (!p.active) return
    const start = p.d[0] + p.d[1] + p.d[2]
    if (p.t < start) p.t = start
  }

  kick(dirSign, mag, zone) {
    this.head.vx += mag * (zone === 'head' ? 1 : 0.4)
    this.head.vy += dirSign * mag * 0.8
    this.flinch = Math.min(1, this.flinch + mag * 0.3)
  }

  updatePunch(dt) {
    const p = this.punch
    if (!p.active) {
      if (this.opening.timer > 0) this.opening.timer = Math.max(0, this.opening.timer - dt)
      p.e = 0
      this.armExt.left += (0 - this.armExt.left) * Math.min(1, dt * 20)
      this.armExt.right += (0 - this.armExt.right) * Math.min(1, dt * 20)
      this.twist += (0 - this.twist) * Math.min(1, dt * 14)
      return
    }
    p.t += dt
    if (p.t >= p.duration) {
      p.active = false
      p.e = 0
      if (!p.hit) this.opening.timer = CFG.counter.window
      this.armExt[p.side] = 0
      return
    }
    let acc = 0
    let phase = 4
    let k = 1
    for (let i = 0; i < 5; i++) {
      if (p.t < acc + p.d[i] || i === 4) {
        phase = i
        k = p.d[i] > 0 ? clamp((p.t - acc) / p.d[i], 0, 1) : 1
        break
      }
      acc += p.d[i]
    }
    p.phase = phase
    p.k = k
    const w = p.cfg.windup
    let e = 0
    if (phase === 0) e = -w * easeOut(k)
    else if (phase === 1) e = -w + (1 + w) * easeOut(k)
    else if (phase === 2) e = 1 + 0.03 * Math.sin(k * Math.PI)
    else if (phase === 3) e = 1 - easeInOut(k)
    else e = 0
    p.e = e
    this.armExt[p.side] = e
    let tw = 0
    if (phase === 0) tw = -0.5 * k
    else if (phase === 1) tw = -0.5 + 1.5 * easeOut(k)
    else if (phase === 2) tw = 1
    else if (phase === 3) tw = 1 - easeInOut(k)
    const sign = p.side === 'left' ? -1 : 1
    this.twist = tw * p.cfg.twist * sign
  }

  update(dt) {
    if (this.ko) {
      this.koT += dt
      this.vel.multiplyScalar(Math.exp(-6 * dt))
      this.pos.x += (this.vel.x + this.ext.x) * dt
      this.pos.z += (this.vel.z + this.ext.z) * dt
      this.ext.multiplyScalar(Math.exp(-4 * dt))
      this.updateHead(dt)
      this.speed = 0
      return
    }
    this.cd = Math.max(0, this.cd - dt)
    const inp = this.input
    const gTarget = inp.guard ? 1 : 0
    const gStep = P.guardRate * dt
    if (this.guard < gTarget) this.guard = Math.min(gTarget, this.guard + gStep)
    else if (this.guard > gTarget) this.guard = Math.max(gTarget, this.guard - gStep)

    this.updatePunch(dt)

    let mx = inp.mx
    let mz = inp.mz
    const len = Math.hypot(mx, mz)
    if (len > 1) {
      mx /= len
      mz /= len
    }
    const moving = len > 0.01
    if (this.runLocked && this.st >= P.runResume) this.runLocked = false
    if (this.st <= 0) this.runLocked = true
    this.running = inp.run && !inp.guard && moving && !this.runLocked && this.st > 0
    let speed = this.running ? P.runSpeed : P.walkSpeed
    if (inp.guard) speed *= P.guardSpeedMul
    const sy = Math.sin(this.yaw)
    const cy = Math.cos(this.yaw)
    const tx = (-sy * mz + cy * mx) * speed
    const tz = (-cy * mz - sy * mx) * speed
    const curSpeed = Math.hypot(this.vel.x, this.vel.z)
    const tgtSpeed = Math.hypot(tx, tz)
    const rate = tgtSpeed > curSpeed ? P.accel : P.decel
    const dx = tx - this.vel.x
    const dz = tz - this.vel.z
    const dl = Math.hypot(dx, dz)
    const maxStep = rate * dt
    if (dl <= maxStep) {
      this.vel.x = tx
      this.vel.z = tz
    } else {
      this.vel.x += (dx / dl) * maxStep
      this.vel.z += (dz / dl) * maxStep
    }
    this.speed = Math.hypot(this.vel.x, this.vel.z)

    if (this.running) {
      this.st = Math.max(0, this.st - P.runCost * dt)
    } else if (!this.punch.active) {
      this.st = Math.min(P.maxSt, this.st + P.regen * dt)
    }

    this.pos.x += (this.vel.x + this.ext.x) * dt
    this.pos.z += (this.vel.z + this.ext.z) * dt
    this.ext.multiplyScalar(Math.exp(-R.extDamp * dt))
    this.updateHead(dt)
    this.flinch = Math.max(0, this.flinch - dt * 2.5)
    this.hitFlash = Math.max(0, this.hitFlash - dt)
  }

  updateHead(dt) {
    const h = this.head
    h.vx += (-140 * h.x - 15 * h.vx) * dt
    h.vy += (-140 * h.y - 15 * h.vy) * dt
    h.x += h.vx * dt
    h.y += h.vy * dt
  }
}

export function applyRing(f, dt, ropes) {
  f.inRope = false
  const axes = ['x', 'z']
  for (let i = 0; i < 2; i++) {
    const a = axes[i]
    const s = f.pos[a] >= 0 ? 1 : -1
    const p = Math.abs(f.pos[a]) - R.contact
    if (p <= 0) continue
    f.inRope = true
    const vOut = (f.vel[a] + f.ext[a]) * s
    const acc = Math.max(0, R.springK * p + (vOut > 0 ? R.springDamp * vOut : R.springDamp * 0.4 * vOut))
    f.ext[a] -= s * acc * dt
    if (p > R.hard - R.contact) {
      f.pos[a] = s * R.hard
      const vo = (f.vel[a] + f.ext[a]) * s
      if (vo > 0) f.ext[a] -= s * vo
    }
    if (ropes) {
      const sideIndex = a === 'x' ? (s > 0 ? 0 : 1) : s > 0 ? 2 : 3
      const u = a === 'x' ? f.pos.z : f.pos.x
      ropes.contact(sideIndex, u, Math.min(p, R.hard - R.contact))
    }
    if (vOut > 1.2 && f.ropeHit <= 0) {
      f.ropeHit = 0.25
      events.push({ type: 'rope', fighter: f, speed: vOut })
    }
  }
  if (f.ropeHit > 0) f.ropeHit -= dt
}

export function separate(a, b) {
  let dx = b.pos.x - a.pos.x
  let dz = b.pos.z - a.pos.z
  let d = Math.hypot(dx, dz)
  const min = P.radius * 2
  if (d >= min) return
  if (d < 1e-4) {
    dx = 1
    dz = 0
    d = 1
  }
  const nx = dx / d
  const nz = dz / d
  const push = (min - Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z)) / 2
  const real = Math.max(push, (min - d) / 2)
  a.pos.x -= nx * real
  a.pos.z -= nz * real
  b.pos.x += nx * real
  b.pos.z += nz * real
  const vn = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz
  if (vn < 0) {
    a.vel.x += nx * vn * 0.5
    a.vel.z += nz * vn * 0.5
    b.vel.x -= nx * vn * 0.5
    b.vel.z -= nz * vn * 0.5
  }
}

const tA = new THREE.Vector3()
const tB = new THREE.Vector3()
const tC = new THREE.Vector3()
const tD = new THREE.Vector3()
const tE = new THREE.Vector3()

function segPointDist(a, b, p) {
  tA.subVectors(b, a)
  const l2 = tA.lengthSq()
  let t = 0
  if (l2 > 1e-9) t = clamp(tB.subVectors(p, a).dot(tA) / l2, 0, 1)
  tC.copy(a).addScaledVector(tA, t)
  return tC.distanceTo(p)
}

function segSegDist(p1, q1, p2, q2) {
  tA.subVectors(q1, p1)
  tB.subVectors(q2, p2)
  tC.subVectors(p1, p2)
  const a = tA.dot(tA)
  const e = tB.dot(tB)
  const f = tB.dot(tC)
  let s
  let t
  if (a <= 1e-9 && e <= 1e-9) {
    return p1.distanceTo(p2)
  }
  if (a <= 1e-9) {
    s = 0
    t = clamp(f / e, 0, 1)
  } else {
    const c = tA.dot(tC)
    if (e <= 1e-9) {
      t = 0
      s = clamp(-c / a, 0, 1)
    } else {
      const b = tA.dot(tB)
      const denom = a * e - b * b
      s = denom > 1e-9 ? clamp((b * f - c * e) / denom, 0, 1) : 0
      t = (b * s + f) / e
      if (t < 0) {
        t = 0
        s = clamp(-c / a, 0, 1)
      } else if (t > 1) {
        t = 1
        s = clamp((b - c) / a, 0, 1)
      }
    }
  }
  tD.copy(p1).addScaledVector(tA, s)
  tE.copy(p2).addScaledVector(tB, t)
  return tD.distanceTo(tE)
}

const headC = new THREE.Vector3()
const torsoA = new THREE.Vector3()
const torsoB = new THREE.Vector3()

export function testHit(attacker, defender, gPrev, gCur) {
  headC.set(defender.pos.x, P.headCenter, defender.pos.z)
  const headD = segPointDist(gPrev, gCur, headC)
  if (headD <= P.headRadius + P.gloveRadius) return 'head'
  torsoA.set(defender.pos.x, P.torsoBottom, defender.pos.z)
  torsoB.set(defender.pos.x, P.torsoTop, defender.pos.z)
  const torsoD = segSegDist(gPrev, gCur, torsoA, torsoB)
  if (torsoD <= P.torsoRadius + P.gloveRadius) return 'torso'
  return null
}

export function applyHit(attacker, defender, zone) {
  const p = attacker.punch
  const cfg = p.cfg
  p.hit = true
  const fx = -Math.sin(defender.yaw)
  const fz = -Math.cos(defender.yaw)
  let ax = attacker.pos.x - defender.pos.x
  let az = attacker.pos.z - defender.pos.z
  const al = Math.hypot(ax, az) || 1
  ax /= al
  az /= al
  const blocked = defender.guardActive() && fx * ax + fz * az > P.guardConeCos
  const counter = defender.isOpen()
  let dmg = cfg.damage
  if (counter) dmg *= CFG.counter.multiplier
  if (blocked) dmg *= 1 - P.guardReduction
  const before = defender.hp
  defender.hp = Math.max(0, defender.hp - dmg)
  const dealt = before - defender.hp
  attacker.stats.landed++
  attacker.stats.damage += dealt
  if (counter) {
    attacker.stats.counters++
    defender.opening.consumed = true
    defender.interrupt()
  }
  const heavy = p.side === 'right'
  let impulse = heavy ? 1.8 : 0.9
  if (counter) impulse = heavy ? 4 : 2.6
  if (blocked) impulse *= 0.45
  defender.ext.x -= ax * impulse
  defender.ext.z -= az * impulse
  defender.hitFlash = 0.4
  const kickMag = (heavy ? 2.4 : 1.4) * (counter ? 2.2 : 1) * (blocked ? 0.4 : 1)
  defender.kick(p.side === 'left' ? 1 : -1, kickMag, zone)
  if (defender.hp <= 0) {
    defender.alive = false
    defender.ko = true
    defender.koT = 0
    defender.input.mx = 0
    defender.input.mz = 0
    defender.input.guard = false
    defender.input.run = false
    defender.running = false
    defender.interrupt()
    defender.ext.x -= ax * 2.2
    defender.ext.z -= az * 2.2
  }
  const ev = {
    type: counter ? 'counter' : blocked ? 'block' : 'hit',
    attacker,
    defender,
    zone,
    damage: dmg,
    counter,
    blocked,
    heavy,
    ko: defender.ko
  }
  events.push(ev)
  return ev
}

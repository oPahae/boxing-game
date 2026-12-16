import { CFG, DIFFICULTY } from './constants.jsx'

const SNAP = 100

function rand(a, b) {
  return a + Math.random() * (b - a)
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2
  while (a < -Math.PI) a += Math.PI * 2
  return a
}

export class OpponentAI {
  constructor(me, player) {
    this.me = me
    this.pl = player
    this.buf = []
    for (let i = 0; i < SNAP; i++) {
      this.buf.push({ t: 0, x: 0, z: 0, punching: false, phase: 0, guard: false, run: false, hp: 20, st: 20, pid: 0 })
    }
    this.diff = DIFFICULTY.normal
    this.reset()
  }

  setDifficulty(name) {
    this.diff = DIFFICULTY[name] || DIFFICULTY.normal
  }

  reset() {
    this.head = 0
    this.count = 0
    this.time = 0
    this.state = 'observe'
    this.stateT = 0.8
    this.reaction = 0.3
    this.reactionT = 1
    this.aimErr = 0
    this.aimErrT = 0
    this.queue = []
    this.queueWait = 0
    this.strafeDir = Math.random() < 0.5 ? -1 : 1
    this.punchTimes = []
    this.lastPid = 0
    this.obsPunching = false
    this.hpAtObs = 20
    this.guardEma = 0
    this.counterT = 0
    this.escapeCd = 0
    this.attackWait = 0
    this.attackSide = 'left'
    this.postAttack = 'observe'
    this.pitchTarget = 0
    this.jabs = 0
    this.crosses = 0
    this.afterGuardCross = false
  }

  record() {
    const p = this.pl
    const s = this.buf[this.head]
    s.t = this.time
    s.x = p.pos.x
    s.z = p.pos.z
    s.punching = p.punch.active
    s.phase = p.punch.phase
    s.guard = p.input.guard && p.guard > 0.5
    s.run = p.running
    s.hp = p.hp
    s.st = p.st
    s.pid = p.punch.id
    this.head = (this.head + 1) % SNAP
    if (this.count < SNAP) this.count++
  }

  observe(delay) {
    const target = this.time - delay
    let last = this.buf[(this.head - 1 + SNAP) % SNAP]
    for (let k = 0; k < this.count; k++) {
      const s = this.buf[(this.head - 1 - k + SNAP * 2) % SNAP]
      last = s
      if (s.t <= target) return s
    }
    return last
  }

  enter(state, dur) {
    this.state = state
    this.stateT = dur
    if (state === 'strafe' && Math.random() < 0.4) this.strafeDir = -this.strafeDir
  }

  pressure() {
    let n = 0
    for (let i = 0; i < this.punchTimes.length; i++) {
      if (this.time - this.punchTimes[i] < 2) n++
    }
    return n
  }

  pick(weights) {
    let total = 0
    for (const k in weights) total += Math.max(0, weights[k])
    let r = Math.random() * total
    for (const k in weights) {
      r -= Math.max(0, weights[k])
      if (r <= 0) return k
    }
    return 'observe'
  }

  startCombo() {
    const roll = Math.random()
    if (roll < 0.28) this.queue = [{ t: 'punch', s: 'left' }, { t: 'punch', s: 'right' }]
    else if (roll < 0.5) this.queue = [{ t: 'punch', s: 'left' }, { t: 'punch', s: 'left' }, { t: 'punch', s: 'right' }]
    else if (roll < 0.68) this.queue = [{ t: 'punch', s: 'left' }, { t: 'move', s: 'retreat' }]
    else if (roll < 0.84) this.queue = [{ t: 'move', s: 'guard' }, { t: 'punch', s: 'right' }]
    else this.queue = [{ t: 'move', s: 'strafe' }, { t: 'punch', s: 'left' }]
    this.queueWait = 0
    this.state = 'combo'
    this.stateT = 6
  }

  choose(o, dist) {
    const me = this.me
    const hpR = me.hp / CFG.fighter.maxHp
    if (me.st < 4) {
      this.enter('recover', rand(1.2, 2.2))
      return
    }
    if (dist > 2.8) {
      this.enter('approach', 3)
      return
    }
    const pr = this.pressure()
    const w = { approach: 0, strafe: 0, attack: 0, combo: 0, guard: 0, retreat: 0, observe: 0 }
    if (dist > 1.5) {
      w.approach = 3
      w.strafe = 2
      w.attack = dist < 1.8 ? 0.6 : 0
      w.observe = 0.4
    } else {
      w.attack = 2.6
      w.combo = me.st > 8 ? 2 * (hpR > 0.35 ? 1 : 0.4) : 0.4
      w.strafe = 1.8
      w.guard = 1 + pr * 1.2 + (hpR < 0.4 ? 2 : 0)
      w.retreat = 0.8 + (hpR < 0.4 ? 1.5 : 0) + (o.run ? 1 : 0)
      w.observe = 0.5
    }
    if (this.guardEma > 0.5) {
      w.strafe += 1.5
      w.combo += 1
      w.attack *= 0.7
    }
    if (pr >= 2) {
      w.guard += 1.5
      w.retreat += 0.5
    }
    if (o.st < 5) {
      w.attack += 1.5
      w.combo += 1.5
    }
    if (o.hp < 6) w.combo += 1
    if (this.jabs > this.crosses * 2 + 4) w.guard += 0.8
    w.attack *= this.diff.aggression
    w.combo *= this.diff.aggression
    const choice = this.pick(w)
    if (choice === 'approach') this.enter('approach', rand(1, 2.2))
    else if (choice === 'strafe') this.enter('strafe', rand(0.6, 1.5))
    else if (choice === 'attack') {
      this.attackSide = Math.random() < (o.guard ? 0.3 : 0.65) ? 'left' : 'right'
      this.attackWait = 0
      this.pitchTarget = Math.random() < 0.5 ? 0 : -0.3
      this.enter('attack', 1.2)
    } else if (choice === 'combo') {
      this.pitchTarget = Math.random() < 0.5 ? 0 : -0.3
      this.startCombo()
    } else if (choice === 'guard') this.enter('guard', rand(0.5, 1.3))
    else if (choice === 'retreat') this.enter('retreat', rand(0.4, 0.9))
    else this.enter('observe', rand(0.3, 0.8))
  }

  update(dt) {
    const me = this.me
    const inp = me.input
    this.time += dt
    this.record()
    inp.mx = 0
    inp.mz = 0
    inp.run = false
    inp.guard = false
    if (me.ko || !this.pl.alive && this.pl.ko) {
      return
    }
    this.reactionT -= dt
    if (this.reactionT <= 0) {
      this.reaction = rand(this.diff.reactionMin, this.diff.reactionMax)
      this.reactionT = rand(0.6, 1.8)
    }
    const o = this.observe(this.reaction)
    const dx = o.x - me.pos.x
    const dz = o.z - me.pos.z
    const dist = Math.hypot(dx, dz)

    this.aimErrT -= dt
    if (this.aimErrT <= 0) {
      this.aimErrT = rand(0.2, 0.5)
      const fatigue = Math.max(0, (10 - me.st) / 10)
      this.aimErr = rand(-0.11, 0.11) * (1 + fatigue) * this.diff.aimErr
    }
    const desired = Math.atan2(-dx, -dz) + this.aimErr
    const diff = wrapAngle(desired - me.yaw)
    const maxTurn = this.diff.turnRate * dt
    me.yaw += Math.max(-maxTurn, Math.min(maxTurn, diff))
    me.pitch += (this.pitchTarget - me.pitch) * Math.min(1, dt * 6)
    const aimOk = Math.abs(diff) < 0.3

    if (o.pid !== this.lastPid) {
      this.lastPid = o.pid
      this.punchTimes.push(this.time)
      if (this.punchTimes.length > 8) this.punchTimes.shift()
      this.hpAtObs = me.hp
      if (this.pl.punch.side === 'left') this.jabs++
      else this.crosses++
      if (dist < 1.4 && this.state !== 'guard' && this.state !== 'recover') {
        const chance = 0.3 + (me.hp < 8 ? 0.25 : 0) + this.diff.guardBonus
        if (Math.random() < chance) {
          this.queue = []
          this.enter('guard', rand(0.4, 0.9))
        }
      }
    }
    if (this.obsPunching && !o.punching) {
      if (me.hp >= this.hpAtObs && dist < 1.9 && me.st >= 3 && this.state !== 'recover') {
        this.counterT = 0.32
        this.queue = []
        this.state = 'counter'
        this.stateT = 0.6
      }
    }
    this.obsPunching = o.punching
    this.guardEma += ((o.guard ? 1 : 0) - this.guardEma) * Math.min(1, dt * 0.5)
    this.escapeCd -= dt
    if (this.counterT > 0) this.counterT -= dt

    const cornered = Math.max(Math.abs(me.pos.x), Math.abs(me.pos.z)) > 2.3 && dist < 2.1
    if (cornered && this.escapeCd <= 0 && this.state !== 'guard' && this.state !== 'counter') {
      this.escapeCd = 1.4
      this.queue = []
      this.enter('strafe', 0.9)
      const sy = Math.sin(me.yaw)
      const cy = Math.cos(me.yaw)
      const rightDotCenter = cy * -me.pos.x - sy * -me.pos.z
      this.strafeDir = rightDotCenter >= 0 ? 1 : -1
    }

    const near = dist < 1.12
    const tooClose = dist < 0.85
    this.stateT -= dt

    if (this.state === 'observe') {
      inp.mx = this.strafeDir * 0.25
      if (tooClose) inp.mz = -0.6
      else if (dist > 1.5) inp.mz = 0.5
      if (this.stateT <= 0) this.choose(o, dist)
    } else if (this.state === 'approach') {
      inp.mz = 1
      inp.run = dist > 3.4 && me.st > 9
      if (dist < 1.4 || this.stateT <= 0) this.choose(o, dist)
    } else if (this.state === 'strafe') {
      inp.mx = this.strafeDir
      if (dist > 1.6) inp.mz = 0.5
      else if (dist < 0.95) inp.mz = -0.5
      if (this.stateT <= 0) {
        if (near && me.st > 5 && Math.random() < 0.45) {
          this.attackSide = 'left'
          this.attackWait = 0
          this.enter('attack', 1)
        } else this.choose(o, dist)
      }
    } else if (this.state === 'attack') {
      if (dist > 1.0) inp.mz = 0.6
      else if (tooClose) inp.mz = -0.4
      this.attackWait += dt
      if (near && aimOk && me.cd <= 0) {
        if (me.tryPunch(this.attackSide)) {
          this.postAttack = Math.random() < 0.3 ? 'retreat' : Math.random() < 0.5 ? 'strafe' : 'observe'
          this.enter(this.postAttack, rand(0.3, 0.8))
        }
      } else if (this.stateT <= 0 || this.attackWait > 1.2) this.choose(o, dist)
    } else if (this.state === 'combo') {
      if (dist > 1.0) inp.mz = 0.5
      else if (tooClose) inp.mz = -0.4
      const step = this.queue[0]
      if (!step || this.stateT <= 0) {
        this.queue = []
        if (Math.random() < 0.4) this.enter('retreat', rand(0.3, 0.7))
        else this.choose(o, dist)
      } else {
        this.queueWait -= dt
        if (step.t === 'punch') {
          if (near && aimOk && me.cd <= 0 && this.queueWait <= 0) {
            if (me.tryPunch(step.s)) {
              this.queue.shift()
              this.queueWait = rand(0.02, 0.12)
            }
          }
        } else {
          const kind = step.s
          this.queue.shift()
          if (kind === 'retreat') this.enter('retreat', rand(0.4, 0.8))
          else if (kind === 'guard') {
            this.enter('guard', rand(0.4, 0.8))
            this.afterGuardCross = true
          } else this.enter('strafe', rand(0.4, 0.7))
        }
      }
    } else if (this.state === 'guard') {
      inp.guard = true
      if (dist < 1.0) inp.mz = -0.3
      if (this.stateT <= 0) {
        if (this.afterGuardCross || Math.random() < 0.3) {
          this.afterGuardCross = false
          this.attackSide = 'right'
          this.attackWait = 0
          this.enter('attack', 1)
        } else this.choose(o, dist)
      }
    } else if (this.state === 'retreat') {
      inp.mz = -1
      inp.run = me.st > 9 && this.pressure() >= 2 && dist < 1.5
      if (this.stateT <= 0 || dist > 2.4) this.choose(o, dist)
    } else if (this.state === 'counter') {
      if (dist > 1.0) inp.mz = 0.6
      if (near && me.cd <= 0 && this.counterT > 0) {
        const side = Math.random() < 0.6 ? 'left' : 'right'
        me.tryPunch(side)
        this.enter('retreat', rand(0.3, 0.6))
      } else if (this.stateT <= 0 || this.counterT <= 0) this.choose(o, dist)
    } else if (this.state === 'recover') {
      inp.guard = dist < 1.8
      if (dist < 1.6) inp.mz = -0.5
      else inp.mx = this.strafeDir * 0.2
      if (me.st >= 12 || this.stateT <= 0 && me.st >= 6) this.choose(o, dist)
    }
    if (me.input.guard && me.punch.active) me.input.guard = false
  }
}

import * as THREE from 'three'

const L1 = 0.38
const L2 = 0.38
const GLOVE_REACH = 0.1
const DOWN = new THREE.Vector3(0, -1, 0)
const AXIS_X = new THREE.Vector3(1, 0, 0)

const v1 = new THREE.Vector3()
const v2 = new THREE.Vector3()
const v3 = new THREE.Vector3()
const v4 = new THREE.Vector3()
const v5 = new THREE.Vector3()
const v6 = new THREE.Vector3()
const v7 = new THREE.Vector3()
const q1 = new THREE.Quaternion()
const q2 = new THREE.Quaternion()
const q3 = new THREE.Quaternion()
const m1 = new THREE.Matrix4()

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v
}

function makeNoiseTexture(size, base, spread, repeat) {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d')
  g.fillStyle = base
  g.fillRect(0, 0, size, size)
  for (let i = 0; i < size * size * 0.35; i++) {
    const v = Math.floor(128 + (Math.random() - 0.5) * spread)
    g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'
    g.fillRect(Math.random() * size, Math.random() * size, 1.5, 1.5)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat, repeat)
  return t
}

export function createMaterials(kind) {
  const bump = makeNoiseTexture(128, '#808080', 90, 2)
  const gloveColor = kind === 'player' ? 0xb3141a : 0x1d4fb8
  const shortColor = kind === 'player' ? 0xb3141a : 0x1c3f94
  return {
    skin: new THREE.MeshStandardMaterial({ color: kind === 'player' ? 0xc08a66 : 0x8f5f43, roughness: 0.55, metalness: 0 }),
    glove: new THREE.MeshStandardMaterial({
      color: gloveColor,
      roughness: 0.38,
      metalness: 0.06,
      bumpMap: bump,
      bumpScale: 0.6
    }),
    trim: new THREE.MeshStandardMaterial({ color: 0xf0f0ee, roughness: 0.6 }),
    seam: new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: 0.8 }),
    shorts: new THREE.MeshStandardMaterial({ color: shortColor, roughness: 0.7 }),
    shoe: new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.5, metalness: 0.1 }),
    hair: new THREE.MeshStandardMaterial({ color: 0x0f0c0a, roughness: 0.9 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.3 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1a0f0c, roughness: 0.6 })
  }
}

function addMesh(parent, geo, mat, x, y, z, sx, sy, sz) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  if (sx !== undefined) m.scale.set(sx, sy, sz)
  parent.add(m)
  return m
}

function buildGlove(mats, shadow) {
  const g = new THREE.Group()
  const fist = addMesh(g, new THREE.SphereGeometry(1, 28, 20), mats.glove, 0, -0.105, 0, 0.1, 0.112, 0.098)
  const knuckle = addMesh(g, new THREE.SphereGeometry(1, 20, 14), mats.glove, 0, -0.16, -0.012, 0.085, 0.05, 0.075)
  const thumb = addMesh(g, new THREE.CapsuleGeometry(0.03, 0.06, 6, 12), mats.glove, 0.088, -0.085, 0.0)
  thumb.rotation.z = -0.25
  const cuff = addMesh(g, new THREE.CylinderGeometry(0.056, 0.062, 0.075, 18), mats.trim, 0, -0.005, 0)
  const strap = addMesh(g, new THREE.CylinderGeometry(0.064, 0.064, 0.012, 18), mats.seam, 0, 0.026, 0)
  const seam1 = addMesh(g, new THREE.TorusGeometry(0.1, 0.0038, 6, 28), mats.seam, 0, -0.13, 0)
  seam1.rotation.x = Math.PI / 2
  seam1.scale.set(1, 0.98, 1.12)
  const seam2 = addMesh(g, new THREE.TorusGeometry(0.095, 0.0034, 6, 24, Math.PI), mats.seam, 0, -0.1, 0.0)
  seam2.rotation.y = Math.PI / 2
  const lace = addMesh(g, new THREE.BoxGeometry(0.03, 0.002, 0.05), mats.white, 0, 0.0, 0.058)
  lace.rotation.x = 0.2
  const center = new THREE.Object3D()
  center.position.set(0, -GLOVE_REACH, 0)
  g.add(center)
  g.userData.center = center
  if (shadow) {
    fist.castShadow = true
    thumb.castShadow = true
    knuckle.castShadow = true
  }
  return g
}

function buildArm(mats, shadow) {
  const upper = new THREE.Group()
  const elbow = new THREE.Group()
  const wrist = new THREE.Group()
  const um = addMesh(upper, new THREE.CapsuleGeometry(0.056, L1 - 0.112, 6, 14), mats.skin, 0, -L1 / 2, 0)
  addMesh(upper, new THREE.SphereGeometry(0.07, 16, 12), mats.skin, 0, 0, 0)
  elbow.position.set(0, -L1, 0)
  upper.add(elbow)
  const fm = addMesh(elbow, new THREE.CapsuleGeometry(0.047, L2 - 0.094, 6, 14), mats.skin, 0, -L2 / 2, 0)
  addMesh(elbow, new THREE.SphereGeometry(0.052, 14, 10), mats.skin, 0, 0, 0)
  wrist.position.set(0, -L2, 0)
  elbow.add(wrist)
  const glove = buildGlove(mats, shadow)
  wrist.add(glove)
  if (shadow) {
    um.castShadow = true
    fm.castShadow = true
  }
  return { upper, elbow, wrist, glove, center: glove.userData.center, qWorld: new THREE.Quaternion() }
}

function solveLimb(upper, elbow, S, Wt, l1, l2, pole, outQ) {
  v1.subVectors(Wt, S)
  let D = v1.length()
  const maxD = l1 + l2 - 0.002
  if (D > maxD) {
    v1.multiplyScalar(maxD / D)
    D = maxD
  }
  if (D < 0.1) {
    v1.set(0, -0.1, 0)
    D = 0.1
  }
  v2.copy(v1).normalize()
  const a = (l1 * l1 - l2 * l2 + D * D) / (2 * D)
  const h = Math.sqrt(Math.max(l1 * l1 - a * a, 0))
  v3.copy(pole).addScaledVector(v2, -pole.dot(v2))
  if (v3.lengthSq() < 1e-6) v3.set(0, 0, -1)
  v3.normalize()
  v4.copy(S).addScaledVector(v2, a).addScaledVector(v3, h)
  v5.subVectors(v4, S).normalize()
  q1.setFromUnitVectors(DOWN, v5)
  upper.position.copy(S)
  upper.quaternion.copy(q1)
  v6.copy(S).add(v1)
  v7.subVectors(v6, v4).normalize()
  q2.copy(q1).invert()
  v7.applyQuaternion(q2)
  q3.setFromUnitVectors(DOWN, v7)
  elbow.quaternion.copy(q3)
  outQ.copy(q1).multiply(q3)
  return v7.copy(v6).sub(v4).normalize()
}

const forearmDir = new THREE.Vector3()
const thumbV = new THREE.Vector3()
const bx = new THREE.Vector3()
const by = new THREE.Vector3()
const bz = new THREE.Vector3()
const qGlove = new THREE.Quaternion()
const poleV = new THREE.Vector3()
const shoulderV = new THREE.Vector3()
const goalV = new THREE.Vector3()
const wristV = new THREE.Vector3()

const REST = [-0.2, -0.2, -0.42]
const GUARD = [0.15, -0.015, -0.36]
const PUNCH = [0.07, -0.07, -0.8]

export function poseArms(arms, pp) {
  const sides = [arms.left, arms.right]
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1
    const arm = sides[i]
    const e = i === 0 ? pp.extL : pp.extR
    const g = pp.guard
    const tw = pp.twist
    shoulderV.set(side * 0.21 * Math.cos(tw) + 0.03 * Math.sin(tw), -0.16, -side * 0.21 * Math.sin(tw) + 0.03 * Math.cos(tw))
    const bx0 = side * (0.2 + (GUARD[0] - 0.2) * g)
    const by0 = REST[1] + (GUARD[1] - REST[1]) * g
    const bz0 = REST[2] + (GUARD[2] - REST[2]) * g
    goalV.set(bx0, by0, bz0)
    goalV.y -= 0.07 * pp.fatigue
    goalV.x += pp.bobX * 0.5 + Math.sin(pp.time * 1.7 + i) * 0.004 * (1 + pp.fatigue * 3)
    goalV.y += pp.bobY + Math.sin(pp.time * 2.1 + i * 2) * 0.005 * (1 + pp.fatigue * 3)
    if (e < 0) {
      const t = Math.min(1, -e / 0.22)
      goalV.x += side * 0.05 * t
      goalV.y -= 0.05 * t
      goalV.z += 0.13 * t
    } else if (e > 0) {
      const tx = side * PUNCH[0]
      goalV.x += (tx - goalV.x) * e
      goalV.y += (PUNCH[1] - goalV.y) * e
      goalV.z += (PUNCH[2] - goalV.z) * e
    }
    if (pp.pitch !== 0 && e > 0) {
      goalV.sub(shoulderV)
      goalV.applyAxisAngle(AXIS_X, pp.pitch * Math.min(1, e))
      goalV.add(shoulderV)
    }
    wristV.subVectors(goalV, shoulderV)
    const len = wristV.length()
    if (len > GLOVE_REACH + 0.05) wristV.multiplyScalar((len - GLOVE_REACH) / len)
    wristV.add(shoulderV)
    const pe = clamp(e, 0, 1)
    poleV.set(side * (0.45 + 0.25 * pe), -1 + 0.5 * pe, 0.25)
    forearmDir.copy(solveLimb(arm.upper, arm.elbow, shoulderV, wristV, L1, L2, poleV, arm.qWorld))
    thumbV.set(-side * (1 - 0.7 * pe), 0.3 + 0.7 * pe, 0)
    by.copy(forearmDir).negate()
    thumbV.addScaledVector(by, -thumbV.dot(by))
    if (thumbV.lengthSq() < 1e-6) thumbV.set(-side, 0, 0)
    bx.copy(thumbV).normalize()
    bz.crossVectors(bx, by)
    m1.makeBasis(bx, by, bz)
    qGlove.setFromRotationMatrix(m1)
    q1.copy(arm.qWorld).invert()
    arm.wrist.quaternion.copy(q1).multiply(qGlove)
  }
}

export function createViewModel() {
  const mats = createMaterials('player')
  const group = new THREE.Group()
  const arms = { left: buildArm(mats, false), right: buildArm(mats, false) }
  group.add(arms.left.upper)
  group.add(arms.right.upper)
  const pp = { extL: 0, extR: 0, guard: 0, fatigue: 0, time: 0, bobX: 0, bobY: 0, pitch: 0, twist: 0 }
  group.traverse((o) => {
    if (o.isMesh) o.frustumCulled = false
  })
  return {
    group,
    arms,
    pp,
    update(f, time, bobX, bobY) {
      pp.extL = f.armExt.left
      pp.extR = f.armExt.right
      pp.guard = f.guard
      pp.fatigue = clamp((10 - f.st) / 10, 0, 1)
      pp.twist = f.twist * 0.6
      pp.time = time
      pp.bobX = bobX
      pp.bobY = bobY
      poseArms(arms, pp)
    },
    getGlove(side, out) {
      return (side === 'left' ? arms.left : arms.right).center.getWorldPosition(out)
    },
    dispose() {
      group.traverse((o) => {
        if (o.isMesh) o.geometry.dispose()
      })
      Object.values(mats).forEach((m) => m.dispose())
    }
  }
}

function buildHead(mats) {
  const head = new THREE.Group()
  const skull = addMesh(head, new THREE.SphereGeometry(1, 28, 22), mats.skin, 0, 0.012, 0, 0.108, 0.128, 0.122)
  skull.castShadow = true
  addMesh(head, new THREE.SphereGeometry(1, 20, 16), mats.skin, 0, -0.07, -0.034, 0.082, 0.072, 0.085)
  addMesh(head, new THREE.SphereGeometry(1, 14, 12), mats.skin, 0, -0.012, -0.118, 0.018, 0.026, 0.024)
  addMesh(head, new THREE.SphereGeometry(1, 12, 10), mats.skin, 0, -0.03, -0.108, 0.026, 0.014, 0.016)
  addMesh(head, new THREE.SphereGeometry(1, 12, 10), mats.skin, -0.045, 0.034, -0.1, 0.04, 0.012, 0.02).rotation.z = 0.15
  addMesh(head, new THREE.SphereGeometry(1, 12, 10), mats.skin, 0.045, 0.034, -0.1, 0.04, 0.012, 0.02).rotation.z = -0.15
  addMesh(head, new THREE.SphereGeometry(1, 12, 10), mats.white, -0.04, 0.012, -0.104, 0.017, 0.011, 0.01)
  addMesh(head, new THREE.SphereGeometry(1, 12, 10), mats.white, 0.04, 0.012, -0.104, 0.017, 0.011, 0.01)
  addMesh(head, new THREE.SphereGeometry(1, 10, 8), mats.dark, -0.04, 0.012, -0.112, 0.008, 0.008, 0.005)
  addMesh(head, new THREE.SphereGeometry(1, 10, 8), mats.dark, 0.04, 0.012, -0.112, 0.008, 0.008, 0.005)
  addMesh(head, new THREE.SphereGeometry(1, 12, 8), mats.dark, 0, -0.062, -0.108, 0.026, 0.005, 0.006)
  addMesh(head, new THREE.SphereGeometry(1, 10, 8), mats.skin, -0.106, 0.0, -0.005, 0.014, 0.03, 0.02)
  addMesh(head, new THREE.SphereGeometry(1, 10, 8), mats.skin, 0.106, 0.0, -0.005, 0.014, 0.03, 0.02)
  const hair = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.hair)
  hair.scale.set(0.114, 0.134, 0.13)
  hair.position.set(0, 0.018, 0.006)
  hair.rotation.x = -0.18
  head.add(hair)
  return head
}

export function createOpponentRig() {
  const mats = createMaterials('opponent')
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)
  const pelvis = new THREE.Group()
  pelvis.position.y = 0.95
  body.add(pelvis)
  const shorts = addMesh(pelvis, new THREE.CylinderGeometry(0.19, 0.225, 0.3, 24), mats.shorts, 0, -0.08, 0)
  shorts.castShadow = true
  addMesh(pelvis, new THREE.CylinderGeometry(0.196, 0.196, 0.05, 24), mats.trim, 0, 0.08, 0)
  addMesh(pelvis, new THREE.CylinderGeometry(0.232, 0.236, 0.028, 24), mats.trim, 0, -0.22, 0)
  const torso = new THREE.Group()
  pelvis.add(torso)
  const abdomen = addMesh(torso, new THREE.CapsuleGeometry(0.15, 0.2, 8, 16), mats.skin, 0, 0.2, 0, 1.12, 1, 0.8)
  abdomen.castShadow = true
  const chest = addMesh(torso, new THREE.SphereGeometry(1, 26, 18), mats.skin, 0, 0.4, 0, 0.225, 0.2, 0.15)
  chest.castShadow = true
  addMesh(torso, new THREE.SphereGeometry(1, 16, 12), mats.skin, -0.09, 0.43, -0.1, 0.09, 0.065, 0.05)
  addMesh(torso, new THREE.SphereGeometry(1, 16, 12), mats.skin, 0.09, 0.43, -0.1, 0.09, 0.065, 0.05)
  addMesh(torso, new THREE.SphereGeometry(1, 16, 12), mats.skin, -0.21, 0.51, 0, 0.075, 0.075, 0.075)
  addMesh(torso, new THREE.SphereGeometry(1, 16, 12), mats.skin, 0.21, 0.51, 0, 0.075, 0.075, 0.075)
  addMesh(torso, new THREE.CylinderGeometry(0.05, 0.062, 0.1, 14), mats.skin, 0, 0.58, 0)
  const head = buildHead(mats)
  head.position.set(0, 0.67, 0)
  torso.add(head)
  const armRoot = new THREE.Group()
  armRoot.position.y = 1.62
  body.add(armRoot)
  const arms = { left: buildArm(mats, true), right: buildArm(mats, true) }
  armRoot.add(arms.left.upper)
  armRoot.add(arms.right.upper)
  const legs = []
  const feet = []
  const stance = [
    new THREE.Vector3(-0.17, 0.08, -0.22),
    new THREE.Vector3(0.17, 0.08, 0.18)
  ]
  for (let i = 0; i < 2; i++) {
    const thigh = new THREE.Group()
    const knee = new THREE.Group()
    const ankle = new THREE.Group()
    addMesh(thigh, new THREE.CapsuleGeometry(0.088, 0.47 - 0.176, 6, 14), mats.skin, 0, -0.235, 0).castShadow = true
    addMesh(thigh, new THREE.SphereGeometry(0.09, 12, 10), mats.skin, 0, 0, 0)
    knee.position.set(0, -0.47, 0)
    thigh.add(knee)
    addMesh(knee, new THREE.CapsuleGeometry(0.062, 0.47 - 0.124, 6, 12), mats.skin, 0, -0.235, 0).castShadow = true
    addMesh(knee, new THREE.SphereGeometry(0.068, 12, 10), mats.skin, 0, 0, 0)
    ankle.position.set(0, -0.47, 0)
    knee.add(ankle)
    body.add(thigh)
    legs.push({ thigh, knee, q: new THREE.Quaternion() })
    const foot = new THREE.Group()
    addMesh(foot, new THREE.SphereGeometry(1, 16, 12), mats.shoe, 0, 0.0, -0.05, 0.065, 0.06, 0.15).castShadow = true
    addMesh(foot, new THREE.CylinderGeometry(0.052, 0.058, 0.1, 12), mats.trim, 0, 0.08, 0.02)
    body.add(foot)
    feet.push(foot)
  }
  const pp = { extL: 0, extR: 0, guard: 0, fatigue: 0, time: 0, bobX: 0, bobY: 0, pitch: 0, twist: 0 }
  const hipL = new THREE.Vector3()
  const ankleT = new THREE.Vector3()
  const kPole = new THREE.Vector3(0, 0, -1)
  let phase = 0
  const rig = {
    root,
    arms,
    mats,
    update(f, dt, time, aimPitch) {
      root.position.set(f.pos.x, 0, f.pos.z)
      root.rotation.y = f.yaw
      const fatigue = clamp((10 - f.st) / 10, 0, 1)
      const speed = f.speed
      phase += speed * dt * 2.3
      const sy = Math.sin(f.yaw)
      const cy = Math.cos(f.yaw)
      const lx = f.vel.x * cy - f.vel.z * sy
      const lz = -(f.vel.x * -sy + f.vel.z * -cy)
      const sp = Math.max(speed, 1e-3)
      const dirX = lx / sp
      const dirZ = lz / sp
      const sf = Math.min(1, speed / 1.2)
      const amp = Math.min(speed, 4.8) * 0.075
      const breathRate = 0.55 + fatigue * 1.1
      const breath = Math.sin(time * breathRate * Math.PI * 2)
      const bounce = Math.abs(Math.sin(phase)) * 0.025 * sf + Math.sin(time * 3.4) * 0.008
      pelvis.position.y = 0.95 - 0.02 - bounce - f.guard * 0.02
      const lean = f.flinch * 0.22 - fatigue * 0.07 - Math.min(speed, 4.5) * 0.012
      pelvis.rotation.x = lean
      pelvis.rotation.z = Math.sin(phase) * 0.03 * sf
      torso.rotation.y = f.twist
      armRoot.position.y = 1.62 - 0.02 - bounce - f.guard * 0.02
      torso.scale.set(1 + breath * 0.008 * (1 + fatigue * 3), 1 + breath * 0.012 * (1 + fatigue * 3), 1)
      head.rotation.x = f.head.x * 0.25 + fatigue * 0.06
      head.rotation.y = f.head.y * 0.25
      pp.extL = f.armExt.left
      pp.extR = f.armExt.right
      pp.guard = f.guard
      pp.fatigue = fatigue
      pp.twist = f.twist
      pp.time = time
      pp.bobX = 0
      pp.bobY = Math.sin(phase * 2) * 0.012 * sf + breath * 0.006
      pp.pitch = aimPitch
      if (f.ko) {
        pp.guard = 0
        pp.fatigue = 1
        pp.extL = 0
        pp.extR = 0
      }
      poseArms(arms, pp)
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1
        hipL.set(side * 0.1, pelvis.position.y - 0.02, 0)
        const off = i * Math.PI
        const s = Math.sin(phase + off)
        const lift = Math.max(0, Math.cos(phase + off)) * 0.1 * sf
        ankleT.set(stance[i].x + dirX * s * amp, stance[i].y + lift, stance[i].z + dirZ * s * amp)
        if (f.ko) {
          ankleT.set(side * 0.14, 0.08, i === 0 ? -0.1 : 0.1)
        }
        kPole.set(side * 0.15, 0, -1)
        solveLimb(legs[i].thigh, legs[i].knee, hipL, ankleT, 0.47, 0.47, kPole, legs[i].q)
        feet[i].position.copy(ankleT)
        feet[i].position.y -= 0.06
      }
      let koP = 0
      body.rotation.x = 0
      body.position.set(0, 0, 0)
      if (f.ko) {
        koP = Math.min(1, f.koT / 0.75)
        const fall = 1 - Math.pow(1 - koP, 2)
        const bounceK = f.koT > 0.75 ? Math.exp(-(f.koT - 0.75) * 7) * Math.sin((f.koT - 0.75) * 16) * 0.06 : 0
        body.rotation.x = fall * 1.5 + bounceK
        body.position.y = fall * 0.12
        head.rotation.x += fall * 0.3
      }
    },
    getGlove(side, out) {
      return (side === 'left' ? arms.left : arms.right).center.getWorldPosition(out)
    },
    setShadows(on) {
      root.traverse((o) => {
        if (o.isMesh && o.userData.keepShadow === undefined) o.userData.keepShadow = o.castShadow
        if (o.isMesh) o.castShadow = on && o.userData.keepShadow
      })
    },
    dispose() {
      root.traverse((o) => {
        if (o.isMesh) o.geometry.dispose()
      })
      Object.values(mats).forEach((m) => m.dispose())
    }
  }
  return rig
}

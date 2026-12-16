import * as THREE from 'three'
import { CFG } from './constants.jsx'

const R = CFG.ring
const LEVELS = R.ropeHeights.length
const SIDES = 4
const N = R.nodes
const RAD = 8
const LEVEL_WEIGHT = [0.75, 1, 1, 0.85]

export class Ropes {
  constructor() {
    const total = SIDES * LEVELS * N
    this.d = new Float32Array(total)
    this.v = new Float32Array(total)
    this.t = new Float32Array(total)
    this.acc = new Float32Array(N)
    this.active = new Uint8Array(SIDES * LEVELS)
    this.meshes = []
    this.group = new THREE.Group()
    this.mats = []
    const idx = []
    for (let j = 0; j < N - 1; j++) {
      for (let a = 0; a < RAD; a++) {
        const a2 = (a + 1) % RAD
        const p0 = j * RAD + a
        const p1 = j * RAD + a2
        const p2 = (j + 1) * RAD + a
        const p3 = (j + 1) * RAD + a2
        idx.push(p0, p2, p1, p1, p2, p3)
      }
    }
    for (let s = 0; s < SIDES; s++) {
      for (let l = 0; l < LEVELS; l++) {
        const geo = new THREE.BufferGeometry()
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * RAD * 3), 3))
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * RAD * 3), 3))
        geo.setIndex(idx)
        const mat = new THREE.MeshStandardMaterial({ color: R.ropeColors[l], roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide })
        if (s === 0) this.mats.push(mat)
        const mesh = new THREE.Mesh(geo, this.mats[l])
        mesh.castShadow = true
        mesh.frustumCulled = false
        this.group.add(mesh)
        this.meshes.push(mesh)
        this.updateGeometry(s, l)
      }
    }
  }

  contact(side, u, p) {
    for (let l = 0; l < LEVELS; l++) {
      const base = (side * LEVELS + l) * N
      for (let j = 1; j < N - 1; j++) {
        const uj = -R.half + (2 * R.half * j) / (N - 1)
        const q = (uj - u) / 0.8
        const tgt = p * Math.exp(-q * q) * LEVEL_WEIGHT[l]
        if (tgt > this.t[base + j]) this.t[base + j] = tgt
      }
    }
  }

  reset() {
    this.d.fill(0)
    this.v.fill(0)
    this.t.fill(0)
    for (let i = 0; i < SIDES * LEVELS; i++) {
      this.active[i] = 1
    }
    this.step(0.0167)
  }

  step(dt) {
    const sub = 2
    const h = dt / sub
    for (let s = 0; s < SIDES; s++) {
      for (let l = 0; l < LEVELS; l++) {
        const base = (s * LEVELS + l) * N
        let energy = 0
        for (let j = 1; j < N - 1; j++) {
          const tgt = this.t[base + j]
          if (tgt > this.d[base + j]) {
            const nd = this.d[base + j] + (tgt - this.d[base + j]) * Math.min(1, dt * 30)
            this.v[base + j] = dt > 0 ? (nd - this.d[base + j]) / dt : 0
            this.d[base + j] = nd
          }
          this.t[base + j] = 0
        }
        for (let k = 0; k < sub; k++) {
          for (let j = 1; j < N - 1; j++) {
            const d = this.d[base + j]
            this.acc[j] = -70 * d - 3 * this.v[base + j] + 350 * (this.d[base + j - 1] + this.d[base + j + 1] - 2 * d)
          }
          for (let j = 1; j < N - 1; j++) {
            this.v[base + j] += this.acc[j] * h
            this.d[base + j] += this.v[base + j] * h
          }
        }
        for (let j = 1; j < N - 1; j++) {
          energy += Math.abs(this.d[base + j]) + Math.abs(this.v[base + j]) * 0.05
        }
        const was = this.active[s * LEVELS + l]
        if (energy > 0.0008) {
          this.active[s * LEVELS + l] = 1
          this.updateGeometry(s, l)
        } else if (was) {
          for (let j = 1; j < N - 1; j++) {
            this.d[base + j] = 0
            this.v[base + j] = 0
          }
          this.active[s * LEVELS + l] = 0
          this.updateGeometry(s, l)
        }
      }
    }
  }

  displacementAt(side, u) {
    const base = side * LEVELS * N
    const j = Math.round(((u + R.half) / (2 * R.half)) * (N - 1))
    return this.d[base + Math.max(0, Math.min(N - 1, j))]
  }

  updateGeometry(s, l) {
    const mesh = this.meshes[s * LEVELS + l]
    const pos = mesh.geometry.attributes.position
    const nor = mesh.geometry.attributes.normal
    const base = (s * LEVELS + l) * N
    const y0 = R.ropeHeights[l]
    const rad = 0.024
    const sign = s % 2 === 0 ? 1 : -1
    const alongX = s >= 2
    for (let j = 0; j < N; j++) {
      const u = -R.half + (2 * R.half * j) / (N - 1)
      const d = this.d[base + j]
      const sag = -0.02 * Math.sin((j / (N - 1)) * Math.PI)
      const out = R.half + d
      for (let a = 0; a < RAD; a++) {
        const ang = (a / RAD) * Math.PI * 2
        const cy = Math.cos(ang)
        const co = Math.sin(ang)
        const o = out + co * rad
        const y = y0 + sag + cy * rad
        const i = (j * RAD + a) * 3
        if (alongX) {
          pos.array[i] = u
          pos.array[i + 2] = sign * o
        } else {
          pos.array[i] = sign * o
          pos.array[i + 2] = u
        }
        pos.array[i + 1] = y
        if (alongX) {
          nor.array[i] = 0
          nor.array[i + 2] = sign * co
        } else {
          nor.array[i] = sign * co
          nor.array[i + 2] = 0
        }
        nor.array[i + 1] = cy
      }
    }
    pos.needsUpdate = true
    nor.needsUpdate = true
  }

  dispose() {
    this.meshes.forEach((m) => m.geometry.dispose())
    this.mats.forEach((m) => m.dispose())
  }
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  draw(g, w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function matTexture() {
  return canvasTexture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#16213a'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 90000; i++) {
      const v = 40 + Math.random() * 40
      g.fillStyle = 'rgba(' + v + ',' + (v + 10) + ',' + (v + 40) + ',0.5)'
      g.fillRect(Math.random() * w, Math.random() * h, 2, 1)
    }
    g.strokeStyle = 'rgba(255,255,255,0.05)'
    for (let i = 0; i < w; i += 6) {
      g.beginPath()
      g.moveTo(i, 0)
      g.lineTo(i, h)
      g.stroke()
    }
    const m = w * 0.0 + 0
    g.lineWidth = 14
    g.strokeStyle = '#a3151b'
    g.strokeRect(w * 0.085, h * 0.085, w * 0.83, h * 0.83)
    g.lineWidth = 6
    g.strokeStyle = '#e9e9e9'
    g.strokeRect(w * 0.11, h * 0.11, w * 0.78, h * 0.78)
    g.beginPath()
    g.arc(w / 2, h / 2, w * 0.18, 0, Math.PI * 2)
    g.lineWidth = 10
    g.strokeStyle = 'rgba(235,235,235,0.85)'
    g.stroke()
    g.fillStyle = 'rgba(235,235,235,0.9)'
    g.font = 'bold ' + Math.floor(w * 0.085) + 'px sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('IRON', w / 2, h / 2 - w * 0.04 + m)
    g.fillStyle = 'rgba(196,22,28,0.95)'
    g.fillText('RING', w / 2, h / 2 + w * 0.05)
  })
}

function bannerTexture(title, sub, accent) {
  return canvasTexture(1024, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0)
    grad.addColorStop(0, '#0a0a10')
    grad.addColorStop(0.5, '#171a26')
    grad.addColorStop(1, '#0a0a10')
    g.fillStyle = grad
    g.fillRect(0, 0, w, h)
    g.fillStyle = accent
    g.fillRect(0, h - 22, w, 10)
    g.fillRect(0, 12, w, 4)
    g.fillStyle = '#f2f2f2'
    g.font = 'bold 120px sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(title, w / 2, h / 2 - 12)
    g.fillStyle = 'rgba(255,255,255,0.6)'
    g.font = '34px sans-serif'
    g.fillText(sub, w / 2, h - 58)
  })
}

const SHIRTS = [0x2b3a55, 0x6b1d1d, 0x1f4d3a, 0x3a3a3f, 0x7d6a3a, 0x30306b, 0x5a2d4a, 0x8a8a8a, 0x1a1a1a, 0xb05c20, 0x3c6e8f, 0x6e6e2a]
const SKINS = [0xf0c8a0, 0xd9a87c, 0xb98560, 0x8d5a3b, 0x6b4128, 0xe8b48a]

export function createArena(scene) {
  const group = new THREE.Group()
  scene.add(group)
  const disposables = []
  const std = (opts) => {
    const m = new THREE.MeshStandardMaterial(opts)
    disposables.push(m)
    return m
  }
  const geoms = []
  const geo = (g) => {
    geoms.push(g)
    return g
  }

  const floor = new THREE.Mesh(geo(new THREE.PlaneGeometry(90, 90)), std({ color: 0x0b0b0f, roughness: 0.9 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -1
  floor.receiveShadow = true
  group.add(floor)

  const plat = new THREE.Mesh(geo(new THREE.BoxGeometry(7.8, 1, 7.8)), std({ color: 0x14141c, roughness: 0.7 }))
  plat.position.y = -0.5
  plat.receiveShadow = true
  plat.castShadow = true
  group.add(plat)

  const skirtMat = std({ color: 0x0d1a38, roughness: 0.85 })
  const skirt = new THREE.Mesh(geo(new THREE.BoxGeometry(7.9, 0.82, 7.9)), skirtMat)
  skirt.position.y = -0.55
  group.add(skirt)
  const trimMat = std({ color: 0xa3151b, roughness: 0.6 })
  const trim = new THREE.Mesh(geo(new THREE.BoxGeometry(7.95, 0.06, 7.95)), trimMat)
  trim.position.y = -0.1
  group.add(trim)

  const mt = matTexture()
  disposables.push(mt)
  const mat = new THREE.Mesh(geo(new THREE.PlaneGeometry(7.4, 7.4)), std({ map: mt, roughness: 0.85 }))
  mat.rotation.x = -Math.PI / 2
  mat.position.y = 0.003
  mat.receiveShadow = true
  group.add(mat)

  const steelMat = std({ color: 0x8a8d96, roughness: 0.35, metalness: 0.8 })
  const padColors = [0xc4161c, 0xf2f2f2, 0x1f55c4, 0xf2f2f2]
  const corners = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1]
  ]
  const postGeo = geo(new THREE.CylinderGeometry(0.07, 0.08, 1.8, 16))
  const padGeo = geo(new THREE.CylinderGeometry(0.13, 0.13, 0.26, 18))
  const capGeo = geo(new THREE.SphereGeometry(0.085, 12, 10))
  corners.forEach((c, i) => {
    const px = c[0] * 3.1
    const pz = c[1] * 3.1
    const post = new THREE.Mesh(postGeo, steelMat)
    post.position.set(px, 0.9, pz)
    post.castShadow = true
    group.add(post)
    const cap = new THREE.Mesh(capGeo, steelMat)
    cap.position.set(px, 1.8, pz)
    group.add(cap)
    const pm = std({ color: padColors[i], roughness: 0.65 })
    for (let l = 0; l < LEVELS; l++) {
      const pad = new THREE.Mesh(padGeo, pm)
      pad.position.set(c[0] * 3.04, R.ropeHeights[l], c[1] * 3.04)
      pad.castShadow = true
      group.add(pad)
    }
    const base = new THREE.Mesh(geo(new THREE.BoxGeometry(0.3, 0.12, 0.3)), steelMat)
    base.position.set(px, 0.06, pz)
    group.add(base)
  })

  const stepMat = std({ color: 0x1b1b24, roughness: 0.7 })
  ;[1, -1].forEach((sx) => {
    for (let k = 0; k < 2; k++) {
      const st = new THREE.Mesh(geo(new THREE.BoxGeometry(0.8, 0.5, 0.5)), stepMat)
      st.position.set(sx * (4.5 + 0.0 - k * 0.5), -0.75 + k * 0.5, 2.0)
      st.position.x = sx * (4.4 - k * 0.0)
      st.scale.set(1, 1, 1)
      group.add(st)
    }
  })

  const ropes = new Ropes()
  group.add(ropes.group)
  disposables.push({ dispose: () => ropes.dispose() })

  const tierMat = std({ color: 0x15151b, roughness: 0.85 })
  const seatMat = std({ color: 0x2a1418, roughness: 0.8 })
  const rows = 6
  const sidesDef = [
    { name: 'east', yaw: Math.PI / 2, len: 12.4, cx: 1, cz: 0 },
    { name: 'west', yaw: -Math.PI / 2, len: 12.4, cx: -1, cz: 0 },
    { name: 'north', yaw: 0, len: 20, cx: 0, cz: 1 },
    { name: 'south', yaw: Math.PI, len: 20, cx: 0, cz: -1 }
  ]
  const spectators = []
  sidesDef.forEach((s) => {
    for (let r = 0; r < rows; r++) {
      const dist = 6.4 + r * 1.0 + 0.5
      const top = -0.55 + r * 0.55
      const h = top + 1
      const tier = new THREE.Mesh(geo(new THREE.BoxGeometry(s.cx !== 0 ? 1 : s.len, h, s.cx !== 0 ? s.len : 1)), tierMat)
      tier.position.set(s.cx * dist, -1 + h / 2, s.cz * dist)
      group.add(tier)
      const count = Math.floor(s.len / 0.62)
      for (let i = 0; i < count; i++) {
        const u = -s.len / 2 + (i + 0.5) * (s.len / count) + (Math.random() - 0.5) * 0.12
        const d = dist + (Math.random() - 0.5) * 0.25
        const x = s.cx !== 0 ? s.cx * d : u
        const z = s.cx !== 0 ? u : s.cz * d
        spectators.push({
          x,
          z,
          y: top,
          yaw: s.yaw + (Math.random() - 0.5) * 0.3,
          shirt: SHIRTS[Math.floor(Math.random() * SHIRTS.length)],
          skin: SKINS[Math.floor(Math.random() * SKINS.length)],
          phase: Math.random() * 6.28,
          freq: 1.5 + Math.random() * 2,
          scale: 0.9 + Math.random() * 0.2,
          cheer: Math.random(),
          dist: Math.hypot(x, z)
        })
      }
    }
  })
  const total = spectators.length
  const bodyGeo = geo(new THREE.CapsuleGeometry(0.17, 0.34, 4, 8))
  const headGeo = geo(new THREE.SphereGeometry(0.11, 8, 6))
  const armGeo = geo(new THREE.CapsuleGeometry(0.05, 0.3, 3, 6))
  const crowdMat = std({ color: 0xffffff, roughness: 0.85 })
  const skinMat = std({ color: 0xffffff, roughness: 0.7 })
  const bodies = new THREE.InstancedMesh(bodyGeo, crowdMat, total)
  const heads = new THREE.InstancedMesh(headGeo, skinMat, total)
  const armsL = new THREE.InstancedMesh(armGeo, crowdMat, total)
  const armsR = new THREE.InstancedMesh(armGeo, crowdMat, total)
  const col = new THREE.Color()
  spectators.forEach((sp, i) => {
    bodies.setColorAt(i, col.setHex(sp.shirt))
    armsL.setColorAt(i, col.setHex(sp.shirt))
    armsR.setColorAt(i, col.setHex(sp.shirt))
    heads.setColorAt(i, col.setHex(sp.skin))
  })
  ;[bodies, heads, armsL, armsR].forEach((m) => {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    m.frustumCulled = false
    group.add(m)
  })
  const dummy = new THREE.Object3D()
  let cheerLevel = 0
  let cheerTarget = 0
  let frame = 0
  let stride = 2
  const crowd = {
    update(dt, time) {
      cheerLevel += (cheerTarget - cheerLevel) * Math.min(1, dt * 3)
      cheerTarget = Math.max(0.12, cheerTarget - dt * 0.25)
      frame++
      if (frame % stride !== 0) return
      for (let i = 0; i < total; i++) {
        const sp = spectators[i]
        const far = sp.dist > 10
        const bob = Math.sin(time * sp.freq + sp.phase) * (0.012 + cheerLevel * 0.05)
        const jump = Math.max(0, Math.sin(time * (sp.freq * 1.6) + sp.phase)) * cheerLevel * sp.cheer * 0.09
        const by = sp.y + 0.55 * sp.scale + bob + jump
        dummy.position.set(sp.x, by, sp.z)
        dummy.rotation.set(0, sp.yaw, 0)
        dummy.scale.setScalar(sp.scale)
        dummy.updateMatrix()
        bodies.setMatrixAt(i, dummy.matrix)
        dummy.position.set(sp.x, by + 0.5 * sp.scale, sp.z)
        dummy.scale.setScalar(sp.scale)
        dummy.updateMatrix()
        heads.setMatrixAt(i, dummy.matrix)
        if (far && (i & 1) === 1) {
          armsL.setMatrixAt(i, dummy.matrix)
          armsR.setMatrixAt(i, dummy.matrix)
          continue
        }
        const idle = Math.max(0, Math.sin(time * 0.35 + sp.phase * 5) - 0.93) * 14
        const raise = Math.min(1, cheerLevel * sp.cheer * 1.6 + idle)
        const wave = Math.sin(time * 7 + sp.phase) * 0.25 * raise
        const th = 0.25 + raise * 2.6 + wave
        const cs = Math.cos(sp.yaw)
        const sn = Math.sin(sp.yaw)
        for (let k = 0; k < 2; k++) {
          const side = k === 0 ? -1 : 1
          const theta = k === 0 ? th : th * 0.85 + 0.1
          const shx = side * 0.2 * sp.scale
          const dxl = side * Math.sin(theta) * 0.2 * sp.scale
          const dyl = -Math.cos(theta) * 0.2 * sp.scale
          const lx = shx + dxl
          dummy.position.set(sp.x + lx * cs, by + 0.22 * sp.scale + dyl, sp.z - lx * sn)
          dummy.rotation.set(0, sp.yaw, 0)
          dummy.rotateZ(side * theta)
          dummy.scale.setScalar(sp.scale)
          dummy.updateMatrix()
          if (k === 0) armsL.setMatrixAt(i, dummy.matrix)
          else armsR.setMatrixAt(i, dummy.matrix)
        }
      }
      bodies.instanceMatrix.needsUpdate = true
      heads.instanceMatrix.needsUpdate = true
      armsL.instanceMatrix.needsUpdate = true
      armsR.instanceMatrix.needsUpdate = true
    },
    cheer(level) {
      cheerTarget = Math.min(1, Math.max(cheerTarget, level))
    },
    setStride(s) {
      stride = s
    }
  }

  const trussMat = std({ color: 0x20222a, roughness: 0.5, metalness: 0.7 })
  const truss = new THREE.Group()
  const beam = (w, h, d, x, y, z) => {
    const m = new THREE.Mesh(geo(new THREE.BoxGeometry(w, h, d)), trussMat)
    m.position.set(x, y, z)
    truss.add(m)
  }
  beam(10, 0.2, 0.2, 0, 7.6, 5)
  beam(10, 0.2, 0.2, 0, 7.6, -5)
  beam(0.2, 0.2, 10, 5, 7.6, 0)
  beam(0.2, 0.2, 10, -5, 7.6, 0)
  beam(10, 0.15, 0.15, 0, 7.6, 0)
  beam(0.15, 0.15, 10, 0, 7.6, 0)
  group.add(truss)

  const lensMat = std({ color: 0xfff4d6, emissive: 0xfff0c8, emissiveIntensity: 3, roughness: 0.2 })
  const housingMat = std({ color: 0x0f0f14, roughness: 0.4, metalness: 0.6 })
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff1cf,
    transparent: true,
    opacity: 0.035,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  })
  disposables.push(beamMat)
  const lamps = [
    [-3.5, 5],
    [3.5, 5],
    [-3.5, -5],
    [3.5, -5],
    [0, 0],
    [5, 3],
    [-5, -3],
    [-5, 3],
    [5, -3]
  ]
  const lightRig = []
  lamps.forEach((p) => {
    const hs = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.22, 0.3, 0.5, 14)), housingMat)
    hs.position.set(p[0], 7.2, p[1])
    group.add(hs)
    const ln = new THREE.Mesh(geo(new THREE.CircleGeometry(0.22, 16)), lensMat)
    ln.rotation.x = Math.PI / 2
    ln.position.set(p[0], 6.94, p[1])
    group.add(ln)
    const cone = new THREE.Mesh(geo(new THREE.ConeGeometry(2.2, 7, 24, 1, true)), beamMat)
    cone.position.set(p[0], 3.45, p[1])
    group.add(cone)
    lightRig.push(p)
  })

  const hemi = new THREE.HemisphereLight(0x6a7a9a, 0x0e0e14, 0.55)
  group.add(hemi)
  const mainSpot = new THREE.SpotLight(0xfff2d8, 300, 30, 0.62, 0.55, 2)
  mainSpot.position.set(0, 9, 0)
  mainSpot.target.position.set(0, 0, 0)
  mainSpot.castShadow = true
  mainSpot.shadow.bias = -0.0004
  mainSpot.shadow.normalBias = 0.02
  mainSpot.shadow.camera.near = 2
  mainSpot.shadow.camera.far = 20
  group.add(mainSpot)
  group.add(mainSpot.target)
  const fill = []
  ;[
    [-4, 5, -4],
    [4, 5, -4],
    [-4, 5, 4],
    [4, 5, 4]
  ].forEach((p) => {
    const l = new THREE.SpotLight(0xdfe8ff, 80, 20, 0.7, 0.8, 2)
    l.position.set(p[0], 7.4, p[2])
    l.target.position.set(0, 0.8, 0)
    group.add(l)
    group.add(l.target)
    fill.push(l)
  })
  const ambientCrowd = new THREE.PointLight(0x3a4a7a, 12, 30, 2)
  ambientCrowd.position.set(0, 4, 0)
  group.add(ambientCrowd)

  const bannerDefs = [
    ['IRON RING', 'CHAMPIONSHIP NIGHT', '#c4161c', 0, 13.5, 4.6, Math.PI],
    ['HEAVYWEIGHT', 'TITLE FIGHT', '#1f55c4', 0, -13.5, 4.6, 0],
    ['KNOCKOUT', 'LIVE', '#c4161c', 13.5, 0, 4.2, -Math.PI / 2],
    ['IRON RING', 'WORLD SERIES', '#1f55c4', -13.5, 0, 4.2, Math.PI / 2]
  ]
  bannerDefs.forEach((b) => {
    const tex = bannerTexture(b[0], b[1], b[2])
    disposables.push(tex)
    const m = new THREE.Mesh(
      geo(new THREE.PlaneGeometry(9, 2.25)),
      new THREE.MeshBasicMaterial({ map: tex, color: 0xbbbbbb })
    )
    disposables.push(m.material)
    m.position.set(b[3], b[5], b[4])
    m.rotation.y = b[6]
    if (b[3] === 0) {
      m.position.set(0, b[5], b[4])
    } else {
      m.position.set(b[3], b[5], 0)
    }
    group.add(m)
  })

  const photog = []
  const pm = std({ color: 0x15151a, roughness: 0.8 })
  const camMat = std({ color: 0x0a0a0a, roughness: 0.4, metalness: 0.5 })
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
  disposables.push(flashMat)
  ;[
    [-2.2, 4.7, Math.PI],
    [2.0, 4.8, Math.PI],
    [4.8, -1.4, -Math.PI / 2],
    [-4.8, 1.2, Math.PI / 2],
    [-1.6, -4.8, 0]
  ].forEach((p) => {
    const g = new THREE.Group()
    const bodyM = new THREE.Mesh(geo(new THREE.CapsuleGeometry(0.2, 0.45, 4, 8)), pm)
    bodyM.position.y = 0.5
    g.add(bodyM)
    const hd = new THREE.Mesh(geo(new THREE.SphereGeometry(0.12, 10, 8)), std({ color: 0xc89a78, roughness: 0.7 }))
    hd.position.y = 1.0
    g.add(hd)
    const cm = new THREE.Mesh(geo(new THREE.BoxGeometry(0.18, 0.14, 0.26)), camMat)
    cm.position.set(0, 1.0, 0.25)
    g.add(cm)
    const fl = new THREE.Mesh(geo(new THREE.SphereGeometry(0.05, 8, 6)), flashMat)
    fl.position.set(0, 1.1, 0.4)
    fl.visible = false
    g.add(fl)
    g.position.set(p[0], -1, p[1])
    g.rotation.y = Math.atan2(-p[0], -p[1]) + Math.PI
    g.rotation.y = Math.atan2(p[0], p[1]) + Math.PI
    group.add(g)
    photog.push({ g, fl, next: Math.random() * 4 })
  })

  const arena = {
    group,
    ropes,
    crowd,
    mainSpot,
    fill,
    update(dt, time) {
      ropes.step(dt)
      crowd.update(dt, time)
      photog.forEach((p) => {
        p.next -= dt
        if (p.next < -0.07) {
          p.fl.visible = false
          p.next = 1.5 + Math.random() * 5
        } else if (p.next < 0) {
          p.fl.visible = true
        }
      })
    },
    setQuality(quality, shadows) {
      crowd.setStride(quality === 'low' ? 4 : quality === 'medium' ? 2 : 1)
      mainSpot.castShadow = shadows
      const size = quality === 'high' ? 2048 : quality === 'medium' ? 1024 : 512
      if (mainSpot.shadow.mapSize.x !== size) {
        mainSpot.shadow.mapSize.set(size, size)
        if (mainSpot.shadow.map) {
          mainSpot.shadow.map.dispose()
          mainSpot.shadow.map = null
        }
      }
      fill.forEach((l, i) => {
        l.visible = quality !== 'low' || i < 2
      })
    },
    dispose() {
      scene.remove(group)
      geoms.forEach((g) => g.dispose())
      disposables.forEach((d) => d.dispose && d.dispose())
      bodies.dispose()
      heads.dispose()
      armsL.dispose()
      armsR.dispose()
    }
  }
  return arena
}

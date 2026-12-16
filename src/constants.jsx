export const CFG = {
  ring: {
    half: 3,
    contact: 2.7,
    hard: 3.1,
    ropeHeights: [0.45, 0.8, 1.15, 1.5],
    ropeColors: [0xc4161c, 0xf2f2f2, 0x1f55c4, 0xf2f2f2],
    springK: 90,
    springDamp: 9,
    extDamp: 4,
    nodes: 21
  },
  fighter: {
    radius: 0.3,
    eyeHeight: 1.62,
    maxHp: 20,
    maxSt: 20,
    walkSpeed: 2.5,
    runSpeed: 4.5,
    guardSpeedMul: 0.5,
    accel: 16,
    decel: 20,
    runCost: 3,
    regen: 2,
    runResume: 1.5,
    guardReduction: 0.75,
    guardRate: 7,
    guardConeCos: 0.3,
    headCenter: 1.62,
    headRadius: 0.15,
    torsoBottom: 0.95,
    torsoTop: 1.25,
    torsoRadius: 0.22,
    gloveRadius: 0.09
  },
  punches: {
    left: {
      name: 'jab',
      damage: 1,
      cooldown: 0.2,
      cost: 1,
      duration: 0.2,
      phases: [0.1, 0.25, 0.2, 0.25, 0.2],
      windup: 0.1,
      twist: 0.12
    },
    right: {
      name: 'cross',
      damage: 2,
      cooldown: 0.6,
      cost: 2,
      duration: 0.6,
      phases: [0.2, 0.2, 0.1, 0.25, 0.25],
      windup: 0.22,
      twist: 0.42
    }
  },
  counter: {
    multiplier: 2,
    window: 0.25,
    hitStop: 0.075
  },
  ai: {
    reactionMin: 0.18,
    reactionMax: 0.4,
    turnRate: 3.6
  },
  maxDelta: 0.05
}

export const DIFFICULTY = {
  easy: { reactionMin: 0.32, reactionMax: 0.4, aimErr: 1.8, turnRate: 2.6, aggression: 0.75, guardBonus: -0.1 },
  normal: { reactionMin: 0.24, reactionMax: 0.36, aimErr: 1, turnRate: 3.6, aggression: 1, guardBonus: 0 },
  hard: { reactionMin: 0.18, reactionMax: 0.26, aimErr: 0.6, turnRate: 4.4, aggression: 1.35, guardBonus: 0.12 }
}

export function staminaMultiplier(st) {
  if (st > 10) return 1
  if (st >= 6) return 2.2
  if (st >= 3) return 3.4
  return 5
}

export const DEFAULT_SETTINGS = {
  sensitivity: 1,
  volume: 0.7,
  quality: 'medium',
  shadows: true,
  shake: 1,
  difficulty: 'normal',
  crowd: 0.3
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem('ironRingSettings')
    if (!raw) return { ...DEFAULT_SETTINGS }
    const parsed = JSON.parse(raw)
    return { ...DEFAULT_SETTINGS, ...parsed }
  } catch (e) {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(s) {
  try {
    localStorage.setItem('ironRingSettings', JSON.stringify(s))
  } catch (e) {
    return
  }
}

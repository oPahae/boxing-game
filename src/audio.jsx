export class GameAudio {
  constructor() {
    this.ctx = null
    this.master = null
    this.noiseBuf = null
    this.volume = 0.7
    this.crowdLevel = 0.3
    this.crowdBase = null
    this.lfoGain = null
    this.airGain = null
    this.crowdGain = null
    this.crowdCheer = null
    this.crowdFilter = null
    this.lastStep = 0
    this.lastBreath = 0
  }

  init() {
    try {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume()
        return
      }
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return
      this.ctx = new AC()
      const comp = this.ctx.createDynamicsCompressor()
      comp.threshold.value = -14
      comp.ratio.value = 4
      this.master = this.ctx.createGain()
      this.master.gain.value = this.volume
      this.master.connect(comp)
      comp.connect(this.ctx.destination)
      const len = this.ctx.sampleRate * 2
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
      const data = this.noiseBuf.getChannelData(0)
      let last = 0
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1
        last = (last + 0.04 * w) / 1.04
        data[i] = w * 0.6 + last * 3
      }
      this.startCrowd()
    } catch (e) {
      this.ctx = null
    }
  }

  setVolume(v) {
    this.volume = v
    try {
      if (this.master) this.master.gain.value = v
    } catch (e) {
      return
    }
  }

  setCrowd(v) {
    this.crowdLevel = v
    try {
      if (this.crowdGain) this.crowdGain.gain.value = 0.15 * v
      if (this.lfoGain) this.lfoGain.gain.value = 0.04 * v
      if (this.airGain) this.airGain.gain.value = 0.01 * v
    } catch (e) {
      return
    }
  }

  marker(kind) {
    if (kind === 2) {
      this.tone({ freq: 1500, freqEnd: 900, dur: 0.12, gain: 0.14, type: 'triangle' })
      this.tone({ freq: 2200, freqEnd: 1400, dur: 0.09, gain: 0.1, delay: 0.05, type: 'triangle' })
    } else if (kind === 1) {
      this.tone({ freq: 1900, freqEnd: 1300, dur: 0.07, gain: 0.12, type: 'triangle' })
    } else {
      this.tone({ freq: 900, freqEnd: 700, dur: 0.05, gain: 0.06, type: 'triangle' })
    }
  }

  suspend() {
    try {
      if (this.ctx && this.ctx.state === 'running') this.ctx.suspend()
    } catch (e) {
      return
    }
  }

  resume() {
    try {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume()
    } catch (e) {
      return
    }
  }

  noiseSource(loop) {
    const s = this.ctx.createBufferSource()
    s.buffer = this.noiseBuf
    s.loop = !!loop
    if (loop) s.loopStart = Math.random()
    return s
  }

  startCrowd() {
    const ctx = this.ctx
    const base = this.noiseSource(true)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 520
    bp.Q.value = 0.5
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 1800
    this.crowdGain = ctx.createGain()
    this.crowdGain.gain.value = 0.15 * this.crowdLevel
    base.connect(bp)
    bp.connect(lp)
    lp.connect(this.crowdGain)
    this.crowdGain.connect(this.master)
    base.start()
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.13
    const lg = ctx.createGain()
    lg.gain.value = 0.04 * this.crowdLevel
    this.lfoGain = lg
    lfo.connect(lg)
    lg.connect(this.crowdGain.gain)
    lfo.start()
    const air = this.noiseSource(true)
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 2400
    const ag = ctx.createGain()
    ag.gain.value = 0.01 * this.crowdLevel
    this.airGain = ag
    air.connect(hp)
    hp.connect(ag)
    ag.connect(this.master)
    air.start()
    const cheer = this.noiseSource(true)
    const f1 = ctx.createBiquadFilter()
    f1.type = 'bandpass'
    f1.frequency.value = 800
    f1.Q.value = 1.2
    this.crowdFilter = f1
    this.crowdCheer = ctx.createGain()
    this.crowdCheer.gain.value = 0
    cheer.connect(f1)
    f1.connect(this.crowdCheer)
    this.crowdCheer.connect(this.master)
    cheer.start()
  }

  cheer(level, dur) {
    try {
      if (!this.ctx) return
      const t = this.ctx.currentTime
      const g = this.crowdCheer.gain
      g.cancelScheduledValues(t)
      g.setValueAtTime(g.value, t)
      g.linearRampToValueAtTime(0.7 * level * this.crowdLevel, t + 0.25)
      g.linearRampToValueAtTime(0, t + dur)
      this.crowdFilter.frequency.cancelScheduledValues(t)
      this.crowdFilter.frequency.setValueAtTime(600, t)
      this.crowdFilter.frequency.linearRampToValueAtTime(1000, t + dur * 0.4)
      this.crowdFilter.frequency.linearRampToValueAtTime(650, t + dur)
    } catch (e) {
      return
    }
  }

  burst(opts) {
    try {
      if (!this.ctx) return
      const ctx = this.ctx
      const t = ctx.currentTime + (opts.delay || 0)
      const src = this.noiseSource(false)
      const f = ctx.createBiquadFilter()
      f.type = opts.type || 'bandpass'
      f.frequency.setValueAtTime(opts.freq, t)
      if (opts.freqEnd) f.frequency.exponentialRampToValueAtTime(opts.freqEnd, t + opts.dur)
      f.Q.value = opts.q || 1
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(opts.gain, t + (opts.attack || 0.005))
      g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur)
      src.connect(f)
      f.connect(g)
      g.connect(this.master)
      src.start(t, Math.random() * 1.5)
      src.stop(t + opts.dur + 0.05)
    } catch (e) {
      return
    }
  }

  tone(opts) {
    try {
      if (!this.ctx) return
      const ctx = this.ctx
      const t = ctx.currentTime + (opts.delay || 0)
      const o = ctx.createOscillator()
      o.type = opts.type || 'sine'
      o.frequency.setValueAtTime(opts.freq, t)
      if (opts.freqEnd) o.frequency.exponentialRampToValueAtTime(opts.freqEnd, t + opts.dur)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(opts.gain, t + (opts.attack || 0.004))
      g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur)
      o.connect(g)
      g.connect(this.master)
      o.start(t)
      o.stop(t + opts.dur + 0.05)
    } catch (e) {
      return
    }
  }

  swing(heavy) {
    this.burst({ type: 'bandpass', freq: 700, freqEnd: heavy ? 2200 : 3000, q: 0.9, dur: heavy ? 0.22 : 0.13, gain: heavy ? 0.22 : 0.14, attack: 0.04 })
  }

  hit(heavy) {
    this.tone({ freq: heavy ? 120 : 150, freqEnd: 45, dur: 0.2, gain: heavy ? 0.7 : 0.5 })
    this.burst({ type: 'lowpass', freq: 1100, q: 0.7, dur: 0.12, gain: heavy ? 0.5 : 0.35 })
    this.burst({ type: 'highpass', freq: 2500, q: 0.7, dur: 0.04, gain: 0.18 })
    this.cheer(heavy ? 0.45 : 0.3, 1.2)
  }

  block(heavy) {
    this.tone({ freq: 90, freqEnd: 55, dur: 0.14, gain: heavy ? 0.4 : 0.3 })
    this.burst({ type: 'lowpass', freq: 520, q: 0.7, dur: 0.09, gain: 0.3 })
    this.burst({ type: 'bandpass', freq: 1600, q: 2, dur: 0.03, gain: 0.08 })
  }

  counter(heavy) {
    this.tone({ freq: heavy ? 90 : 110, freqEnd: 28, dur: 0.45, gain: 0.95 })
    this.tone({ freq: 55, freqEnd: 30, dur: 0.6, gain: 0.5, delay: 0.02 })
    this.burst({ type: 'lowpass', freq: 1600, q: 0.7, dur: 0.22, gain: 0.7 })
    this.burst({ type: 'highpass', freq: 2200, q: 0.8, dur: 0.07, gain: 0.35 })
    this.cheer(0.85, 2)
  }

  bell(count) {
    try {
      if (!this.ctx) return
      for (let n = 0; n < count; n++) {
        const delay = n * 0.32
        const parts = [1, 2.76, 5.4, 8.93]
        const gains = [0.22, 0.14, 0.08, 0.04]
        parts.forEach((p, i) => {
          this.tone({ freq: 640 * p, dur: 2.2 - i * 0.35, gain: gains[i], delay, attack: 0.002 })
        })
      }
    } catch (e) {
      return
    }
  }

  step(running) {
    const now = performance.now()
    if (now - this.lastStep < (running ? 230 : 380)) return
    this.lastStep = now
    this.burst({ type: 'lowpass', freq: 260, q: 0.8, dur: 0.07, gain: running ? 0.05 : 0.03 })
  }

  breath(intensity) {
    const now = performance.now()
    if (now - this.lastBreath < 1700 - intensity * 900) return
    this.lastBreath = now
    this.burst({ type: 'bandpass', freq: 650, freqEnd: 900, q: 0.8, dur: 0.55, gain: 0.015 + intensity * 0.04, attack: 0.2 })
  }

  rope(speed) {
    const g = Math.min(0.25, 0.06 + speed * 0.03)
    this.tone({ freq: 95, freqEnd: 70, dur: 0.3, gain: g * 0.5, type: 'sawtooth' })
    this.burst({ type: 'lowpass', freq: 400, q: 0.7, dur: 0.2, gain: g })
  }

  ko() {
    this.tone({ freq: 70, freqEnd: 30, dur: 0.6, gain: 0.7 })
    this.burst({ type: 'lowpass', freq: 600, q: 0.7, dur: 0.4, gain: 0.5, delay: 0.55 })
    this.cheer(1, 4.5)
  }
}

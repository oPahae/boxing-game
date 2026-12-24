import { useEffect } from 'react'
import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react'

// Ajoutez ici un serveur TURN si la voix ne passe pas (réseaux mobiles / NAT stricts)
const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }]

export class VoiceChat {
  constructor(net, side, onState) {
    this.net = net
    this.side = side
    this.onState = onState
    this.closed = false
    this.state = { status: 'connecting', hasMic: true, muted: false, deaf: false }
    this.audio = new Audio()
    this.audio.autoplay = true
    this.queue = this.setup().catch(() => this.update({ status: 'failed' }))
  }

  update(patch) {
    if (this.closed) return
    this.state = { ...this.state, ...patch }
    this.onState(this.state)
  }

  signal(data) {
    if (!this.closed) this.net.send({ t: 'v', ...data })
  }

  async setup() {
    this.update({})
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      })
    } catch (e) {
      this.update({ hasMic: false })
    }
    if (this.closed) return this.stopMic()
    this.stream?.getAudioTracks().forEach((t) => { t.enabled = !this.state.muted })
    const pc = (this.pc = new RTCPeerConnection({ iceServers: ICE_SERVERS }))
    pc.onicecandidate = (e) => e.candidate && this.signal({ candidate: e.candidate })
    pc.ontrack = (e) => {
      this.audio.srcObject = e.streams[0] || new MediaStream([e.track])
      this.audio.play().catch(() => {})
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') this.update({ status: 'on' })
      if (pc.connectionState === 'failed') this.update({ status: 'failed' })
    }
    this.stream?.getTracks().forEach((t) => pc.addTrack(t, this.stream))
    // Le joueur 0 lance l'offre quand le joueur 1 se déclare prêt
    if (this.side === 1) this.signal({ hello: true })
  }

  handle(m) {
    // File d'attente : les messages sont traités dans l'ordre, après l'initialisation
    this.queue = this.queue.then(async () => {
      const pc = this.pc
      if (this.closed || !pc) return
      if (m.hello && this.side === 0) {
        if (!this.stream) pc.addTransceiver('audio', { direction: 'recvonly' })
        await pc.setLocalDescription(await pc.createOffer())
        this.signal({ sdp: pc.localDescription })
      } else if (m.sdp) {
        await pc.setRemoteDescription(m.sdp)
        if (m.sdp.type === 'offer') {
          await pc.setLocalDescription(await pc.createAnswer())
          this.signal({ sdp: pc.localDescription })
        }
      } else if (m.candidate) {
        await pc.addIceCandidate(m.candidate)
      }
    }).catch(() => this.update({ status: 'failed' }))
  }

  toggleMic() {
    const muted = !this.state.muted
    this.stream?.getAudioTracks().forEach((t) => { t.enabled = !muted })
    this.update({ muted })
  }

  toggleSound() {
    this.audio.muted = !this.state.deaf
    this.update({ deaf: this.audio.muted })
  }

  stopMic() {
    this.stream?.getTracks().forEach((t) => t.stop())
  }

  close() {
    this.closed = true
    this.stopMic()
    this.pc?.close()
    this.audio.srcObject = null
  }
}

export function VoiceControls({ voice, chat }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key.toLowerCase() === 'v' && !e.repeat && e.target.tagName !== 'INPUT') chat.current?.toggleMic()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [chat])

  const off = !voice.hasMic || voice.muted
  const style = (red) => 'border p-2 ' + (red ? 'border-red-500 bg-red-600' : 'border-white/30 bg-black/60')
  const label = { connecting: 'Voix : connexion…', on: 'Voix connectée', failed: 'Voix indisponible' }[voice.status]

  return (
    <div className="absolute left-1/2 top-3 z-50 flex -translate-x-1/2 flex-col items-center gap-1 text-white">
      <div className="flex gap-2">
        <button className={style(off)} disabled={!voice.hasMic} onClick={() => chat.current?.toggleMic()} aria-label="Micro" title="Micro (V)">
          {off ? <MicOff size={20} /> : <Mic size={20} />}
        </button>
        <button className={style(voice.deaf)} onClick={() => chat.current?.toggleSound()} aria-label="Son adversaire" title="Son de l'adversaire">
          {voice.deaf ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>
      </div>
      <span className="text-[10px] text-white/60">{voice.hasMic ? label : 'Micro refusé'}</span>
    </div>
  )
}

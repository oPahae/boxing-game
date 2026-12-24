import { useCallback, useEffect, useRef, useState } from 'react'
import Game from './game.jsx'
import { loadSettings, saveSettings } from './constants.jsx'
import { authenticate, restoreSession, logout, getToken } from './api.jsx'
import { NetClient } from './network.jsx'
import { VoiceChat, VoiceControls } from './voice.jsx'
import {
  MainMenu,
  Hud,
  PauseMenu,
  SettingsPanel,
  ControlsPanel,
  EndScreen,
  AuthPanel,
  OnlinePanel,
  ReadyOverlay,
  WaitOverlay
} from './interface.jsx'

const IDLE = { phase: 'idle', code: '', opponent: '', side: 0, error: '' }

export default function App() {
  const [screen, setScreen] = useState('menu')
  const [panel, setPanel] = useState(null)
  const [settings, setSettings] = useState(loadSettings)
  const [result, setResult] = useState(null)
  const [user, setUser] = useState(null)
  const [authError, setAuthError] = useState('')
  const [busy, setBusy] = useState(false)
  const [online, setOnline] = useState(IDLE)
  const [onlineGame, setOnlineGame] = useState(false)
  const engineRef = useRef(null)
  const hudRef = useRef({})
  const netRef = useRef(null)
  const afterAuth = useRef(null)
  const voiceRef = useRef(null)
  const [voice, setVoice] = useState(null)

  const stopVoice = () => {
    if (voiceRef.current) voiceRef.current.close()
    voiceRef.current = null
    setVoice(null)
  }

  useEffect(() => {
    let alive = true
    restoreSession().then((name) => {
      if (alive && name) setUser(name)
    })
    return () => {
      alive = false
    }
  }, [])

  const onPause = useCallback(() => setScreen('paused'), [])
  const onEnd = useCallback((r) => {
    setResult(r)
    setScreen('ended')
  }, [])

  const changeSettings = (s) => {
    setSettings(s)
    saveSettings(s)
  }

  const closeNet = () => {
    stopVoice()
    if (netRef.current) {
      netRef.current.send({ t: 'leave' })
      netRef.current.close()
      netRef.current = null
    }
  }

  const handleNetMessage = (m) => {
    const engine = engineRef.current
    if (m.t === 'created') setOnline((o) => ({ ...o, phase: 'waiting', code: m.code, error: '' }))
    else if (m.t === 'start') {
      setPanel(null)
      setOnline((o) => ({ ...o, phase: 'ready', opponent: m.opponent, side: m.side, error: '' }))
      if (!voiceRef.current) voiceRef.current = new VoiceChat(netRef.current, m.side, setVoice)
    } else if (m.t === 'v') {
      if (voiceRef.current) voiceRef.current.handle(m)
    } else if (m.t === 'go') {
      if (engine) engine.onlineGo()
      setOnline((o) => ({ ...o, phase: 'playing' }))
    } else if (m.t === 'left') {
      stopVoice()
      if (engine && engine.online && (engine.mode === 'playing' || engine.mode === 'ended') && !engine.reported) {
        engine.opponentLeft()
        setOnline((o) => ({ ...o, phase: 'playing' }))
      } else {
        setOnline((o) => ({ ...o, phase: 'lobby', error: "L'adversaire a quitté la partie" }))
        setScreen((sc) => (sc === 'ended' ? sc : 'menu'))
        setPanel('online')
      }
    } else if (m.t === 'error') setOnline((o) => ({ ...o, error: m.msg }))
    else if (engine) engine.handleNet(m)
  }

  const connectNet = () => {
    if (netRef.current) return
    netRef.current = new NetClient(getToken(), {
      message: handleNetMessage,
      close: () => {
        netRef.current = null
        stopVoice()
        if (engineRef.current && engineRef.current.online) engineRef.current.toMenu()
        setOnlineGame(false)
        setScreen('menu')
        setOnline({ ...IDLE, phase: 'lobby', error: 'Connexion au serveur perdue' })
        setPanel('online')
      }
    })
  }

  const openOnline = () => {
    if (!user) {
      afterAuth.current = 'online'
      setAuthError('')
      setPanel('auth')
      return
    }
    setOnline({ ...IDLE, phase: 'lobby' })
    connectNet()
    setPanel('online')
  }

  const submitAuth = async (mode, username, password) => {
    setBusy(true)
    setAuthError('')
    try {
      const name = await authenticate(mode, username, password)
      setUser(name)
      setPanel(null)
      if (afterAuth.current === 'online') {
        afterAuth.current = null
        setOnline({ ...IDLE, phase: 'lobby' })
        setPanel('online')
        setTimeout(connectNet, 0)
      }
    } catch (e) {
      setAuthError(e.message)
    }
    setBusy(false)
  }

  const doLogout = async () => {
    closeNet()
    await logout()
    setUser(null)
    setOnline(IDLE)
  }

  const play = () => {
    setPanel(null)
    setResult(null)
    setOnlineGame(false)
    if (engineRef.current) engineRef.current.startFight()
    setScreen('playing')
  }

  const resume = () => {
    if (engineRef.current) engineRef.current.resume()
    setScreen('playing')
  }

  const restart = () => {
    setResult(null)
    if (engineRef.current) engineRef.current.restart()
    setScreen('playing')
  }

  const toMenu = () => {
    closeNet()
    if (engineRef.current) engineRef.current.toMenu()
    setResult(null)
    setPanel(null)
    setOnlineGame(false)
    setOnline(IDLE)
    setScreen('menu')
  }

  const startOnlineFight = () => {
    if (!engineRef.current || !netRef.current) return
    engineRef.current.beginOnline(netRef.current, online.side)
    netRef.current.send({ t: 'ready' })
    setOnlineGame(true)
    setResult(null)
    setPanel(null)
    setOnline((o) => ({ ...o, phase: 'waitgo' }))
    setScreen('playing')
  }

  const replay = () => {
    if (onlineGame && netRef.current) {
      netRef.current.send({ t: 'rematch' })
      setOnline((o) => ({ ...o, phase: 'rematch' }))
    } else restart()
  }

  const inFight = screen === 'playing' || screen === 'paused' || screen === 'ended'
  const names = {
    player: user || 'Vous',
    opponent: onlineGame && online.opponent ? online.opponent : 'Adversaire'
  }
  const showReady = online.phase === 'ready' && !panel
  const showWait = onlineGame && (online.phase === 'waitgo' || online.phase === 'rematch')

  const fighting = screen === 'playing' && !panel && !showWait

  useEffect(() => {
    if (window.IronRingHost) window.IronRingHost.postMessage(fighting ? 'fight' : 'menu')
  }, [fighting])

  return (
    <div className="relative h-screen w-screen select-none overflow-hidden bg-black font-sans text-white">
      <Game engineRef={engineRef} hudRef={hudRef} settings={settings} onPause={onPause} onEnd={onEnd} />
      <Hud hudRef={hudRef} visible={inFight} names={names} />
      {screen === 'menu' && !panel && (
        <MainMenu
          onPlay={play}
          onOnline={openOnline}
          onSettings={() => setPanel('settings')}
          onControls={() => setPanel('controls')}
          user={user}
          onAuth={() => {
            afterAuth.current = null
            setAuthError('')
            setPanel('auth')
          }}
          onLogout={doLogout}
        />
      )}
      {screen === 'paused' && !panel && (
        <PauseMenu onResume={resume} onRestart={restart} onSettings={() => setPanel('settings')} onMenu={toMenu} online={onlineGame} />
      )}
      {screen === 'ended' && result && !showWait && (
        <EndScreen result={result} onReplay={replay} onMenu={toMenu} canReplay={!(onlineGame && result.forfeit)} />
      )}
      {showWait && <WaitOverlay text={online.phase === 'rematch' ? "En attente de l'adversaire" : "En attente de l'adversaire..."} onLeave={toMenu} />}
      {showReady && <ReadyOverlay opponent={online.opponent} onGo={startOnlineFight} onLeave={toMenu} />}
      {panel === 'settings' && <SettingsPanel settings={settings} onChange={changeSettings} onBack={() => setPanel(null)} />}
      {panel === 'controls' && <ControlsPanel onBack={() => setPanel(null)} />}
      {panel === 'auth' && (
        <AuthPanel
          onSubmit={submitAuth}
          onBack={() => {
            afterAuth.current = null
            setPanel(null)
          }}
          error={authError}
          busy={busy}
        />
      )}
      {voice && <VoiceControls voice={voice} chat={voiceRef} />}
      {panel === 'online' && (
        <OnlinePanel
          online={online}
          user={user}
          onCreate={() => {
            setOnline((o) => ({ ...o, error: '' }))
            if (netRef.current) netRef.current.send({ t: 'create' })
          }}
          onJoin={(code) => {
            setOnline((o) => ({ ...o, error: '' }))
            if (netRef.current) netRef.current.send({ t: 'join', code })
          }}
          onBack={() => {
            closeNet()
            setOnline(IDLE)
            setPanel(null)
          }}
        />
      )}
    </div>
  )
}

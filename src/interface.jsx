import { useState } from 'react'
import { Play, Settings, Keyboard, RotateCcw, Home, Pause, Trophy, Skull, ArrowLeft, Crosshair, Globe, User, LogOut, Copy, Check, Swords, Loader, X } from 'lucide-react'

const btn =
  'group flex w-full items-center gap-3 border border-white/15 bg-white/5 px-6 py-3 text-left text-sm font-semibold uppercase tracking-[0.2em] text-white backdrop-blur transition hover:border-red-500 hover:bg-red-600/20 active:scale-[0.99]'
const btnPrimary =
  'group flex w-full items-center gap-3 border border-red-500 bg-red-600 px-6 py-3 text-left text-sm font-bold uppercase tracking-[0.2em] text-white transition hover:bg-red-500 active:scale-[0.99]'

export function Title() {
  return (
    <div className="mb-10">
      <div className="mb-2 h-1 w-16 bg-red-600" />
      <h1 className="text-6xl font-black uppercase leading-none tracking-tight text-white">
        Iron
        <span className="block text-red-600">Ring</span>
      </h1>
      <p className="mt-3 text-xs uppercase tracking-[0.35em] text-white/50">Championnat poids lourds</p>
    </div>
  )
}

export function MainMenu({ onPlay, onOnline, onSettings, onControls, user, onAuth, onLogout }) {
  return (
    <div className="absolute inset-0 flex items-center bg-gradient-to-r from-black/85 via-black/45 to-transparent px-10 md:px-24">
      <div className="absolute right-6 top-5 flex items-center gap-3">
        {user ? (
          <>
            <div className="flex items-center gap-2 border border-white/15 bg-black/50 px-4 py-2 text-xs font-bold uppercase tracking-[0.2em] text-white">
              <User size={14} className="text-red-500" />
              {user}
            </div>
            <button
              onClick={onLogout}
              className="flex items-center gap-2 border border-white/15 bg-black/50 px-3 py-2 text-xs font-bold uppercase tracking-[0.2em] text-white/70 transition hover:border-red-500 hover:text-white"
            >
              <LogOut size={14} />
              Déconnexion
            </button>
          </>
        ) : (
          <button
            onClick={onAuth}
            className="flex items-center gap-2 border border-white/20 bg-black/50 px-4 py-2 text-xs font-bold uppercase tracking-[0.2em] text-white transition hover:border-red-500"
          >
            <User size={14} />
            Connexion
          </button>
        )}
      </div>
      <div className="w-full max-w-sm">
        <Title />
        <div className="flex flex-col gap-3">
          <button className={btnPrimary} onClick={onPlay}>
            <Play size={18} />
            Jouer
          </button>
          <button className={btn} onClick={onOnline}>
            <Globe size={18} />
            Mode en ligne
          </button>
          <button className={btn} onClick={onSettings}>
            <Settings size={18} />
            Paramètres
          </button>
          <button className={btn} onClick={onControls}>
            <Keyboard size={18} />
            Commandes
          </button>
        </div>
      </div>
    </div>
  )
}

function Bar({ label, align, hpRef, ghostRef, flashRef, stRef, hpTxt, stTxt, setRef }) {
  const right = align === 'right'
  const origin = right ? 'origin-right' : 'origin-left'
  return (
    <div className={'w-72 ' + (right ? 'text-right' : 'text-left')}>
      <div className="mb-1 text-xs font-bold uppercase tracking-[0.3em] text-white/90">{label}</div>
      <div className="relative h-3 overflow-hidden border border-white/20 bg-black/60">
        <div ref={setRef(ghostRef)} className={'absolute inset-0 bg-white/60 ' + origin} />
        <div ref={setRef(hpRef)} className={'absolute inset-0 bg-red-600 ' + origin} />
        <div ref={setRef(flashRef)} className="absolute inset-0 bg-white opacity-0" />
      </div>
      <div ref={setRef(hpTxt)} className="mt-0.5 text-[11px] font-semibold tabular-nums text-white/80" />
      <div className="mt-1 relative h-2 overflow-hidden border border-white/15 bg-black/60">
        <div ref={setRef(stRef)} className={'absolute inset-0 bg-sky-400 ' + origin} />
      </div>
      <div ref={setRef(stTxt)} className="mt-0.5 text-[11px] font-semibold tabular-nums text-white/60" />
    </div>
  )
}

export function Hud({ hudRef, visible, names }) {
  const setRef = (key) => (el) => {
    if (!hudRef.current) hudRef.current = {}
    hudRef.current[key] = el
  }
  return (
    <div className={'pointer-events-none absolute inset-0 transition-opacity duration-300 ' + (visible ? 'opacity-100' : 'opacity-0')}>
      <div ref={setRef('vignette')} className="absolute inset-0 opacity-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(190,10,10,0.75)_100%)]" />
      <div ref={setRef('fatigue')} className="absolute inset-0 opacity-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.85)_100%)]" />
      <div className="absolute left-6 top-5">
        <Bar label={names.player} align="left" hpRef="pHp" ghostRef="pHpG" flashRef="pFlash" stRef="pSt" hpTxt="pHpTxt" stTxt="pStTxt" setRef={setRef} />
      </div>
      <div className="absolute right-6 top-5">
        <Bar label={names.opponent} align="right" hpRef="oHp" ghostRef="oHpG" flashRef="oFlash" stRef="oSt" hpTxt="oHpTxt" stTxt="oStTxt" setRef={setRef} />
      </div>
      <div className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/40" />
      <div ref={setRef('hitmark')} className="absolute left-1/2 top-1/2 text-white opacity-0">
        <X size={44} strokeWidth={3} />
      </div>
    </div>
  )
}

function Overlay({ children }) {
  return (
    <div className="absolute inset-0 flex overflow-y-auto bg-black/70 backdrop-blur-sm">
      <div className="m-auto flex w-full justify-center">{children}</div>
    </div>
  )
}

export function PauseMenu({ onResume, onRestart, onSettings, onMenu, online }) {
  return (
    <Overlay>
      <div className="w-full max-w-sm border border-white/10 bg-neutral-950/90 p-8">
        <div className="mb-6 flex items-center gap-3 text-white">
          <Pause size={20} className="text-red-500" />
          <h2 className="text-xl font-black uppercase tracking-[0.25em]">Pause</h2>
        </div>
        <div className="flex flex-col gap-3">
          <button className={btnPrimary} onClick={onResume}>
            <Play size={18} />
            Reprendre
          </button>
          {!online && (
            <button className={btn} onClick={onRestart}>
              <RotateCcw size={18} />
              Recommencer
            </button>
          )}
          <button className={btn} onClick={onSettings}>
            <Settings size={18} />
            Paramètres
          </button>
          <button className={btn} onClick={onMenu}>
            <Home size={18} />
            {online ? 'Quitter la partie' : 'Retour au menu'}
          </button>
        </div>
        {online && <div className="mt-4 text-xs text-white/50">Le combat continue pendant que ce menu est ouvert.</div>}
      </div>
    </Overlay>
  )
}

function Slider({ label, value, min, max, step, onChange, format }) {
  return (
    <label className="block">
      <div className="mb-1 flex justify-between text-xs uppercase tracking-[0.2em] text-white/70">
        <span>{label}</span>
        <span className="tabular-nums text-white">{format(value)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-1 w-full cursor-pointer appearance-none bg-white/20 accent-red-600"
      />
    </label>
  )
}

export function SettingsPanel({ settings, onChange, onBack }) {
  const set = (k, v) => onChange({ ...settings, [k]: v })
  const qualities = [
    ['low', 'Faible'],
    ['medium', 'Moyenne'],
    ['high', 'Élevée']
  ]
  const difficulties = [
    ['easy', 'Facile'],
    ['normal', 'Normal'],
    ['hard', 'Difficile']
  ]
  return (
    <Overlay>
      <div className="w-full max-w-md border border-white/10 bg-neutral-950/95 p-8">
        <div className="mb-6 flex items-center gap-3 text-white">
          <Settings size={20} className="text-red-500" />
          <h2 className="text-xl font-black uppercase tracking-[0.25em]">Paramètres</h2>
        </div>
        <div className="flex flex-col gap-5">
          <Slider label="Sensibilité de la souris" value={settings.sensitivity} min={0.2} max={3} step={0.05} onChange={(v) => set('sensitivity', v)} format={(v) => v.toFixed(2)} />
          <Slider label="Volume général" value={settings.volume} min={0} max={1} step={0.01} onChange={(v) => set('volume', v)} format={(v) => Math.round(v * 100) + '%'} />
          <Slider label="Ambiance de la foule" value={settings.crowd} min={0} max={1} step={0.01} onChange={(v) => set('crowd', v)} format={(v) => Math.round(v * 100) + '%'} />
          <Slider label="Intensité des secousses" value={settings.shake} min={0} max={2} step={0.05} onChange={(v) => set('shake', v)} format={(v) => Math.round(v * 100) + '%'} />
          <div>
            <div className="mb-2 text-xs uppercase tracking-[0.2em] text-white/70">Niveau de difficulté</div>
            <div className="grid grid-cols-3 gap-2">
              {difficulties.map((q) => (
                <button
                  key={q[0]}
                  onClick={() => set('difficulty', q[0])}
                  className={
                    'border px-3 py-2 text-xs font-bold uppercase tracking-widest transition ' +
                    (settings.difficulty === q[0] ? 'border-red-500 bg-red-600 text-white' : 'border-white/15 bg-white/5 text-white/70 hover:border-white/40')
                  }
                >
                  {q[1]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 text-xs uppercase tracking-[0.2em] text-white/70">Qualité graphique</div>
            <div className="grid grid-cols-3 gap-2">
              {qualities.map((q) => (
                <button
                  key={q[0]}
                  onClick={() => set('quality', q[0])}
                  className={
                    'border px-3 py-2 text-xs font-bold uppercase tracking-widest transition ' +
                    (settings.quality === q[0] ? 'border-red-500 bg-red-600 text-white' : 'border-white/15 bg-white/5 text-white/70 hover:border-white/40')
                  }
                >
                  {q[1]}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={() => set('shadows', !settings.shadows)}
            className="flex items-center justify-between border border-white/15 bg-white/5 px-4 py-3 text-xs font-bold uppercase tracking-[0.2em] text-white"
          >
            <span>Ombres</span>
            <span className={settings.shadows ? 'text-red-500' : 'text-white/40'}>{settings.shadows ? 'Activées' : 'Désactivées'}</span>
          </button>
        </div>
        <button className={btn + ' mt-7'} onClick={onBack}>
          <ArrowLeft size={18} />
          Retour
        </button>
      </div>
    </Overlay>
  )
}

function Key({ children }) {
  return (
    <span className="inline-flex min-w-9 items-center justify-center border border-white/30 bg-white/10 px-2 py-1 text-xs font-bold text-white">
      {children}
    </span>
  )
}

export function ControlsPanel({ onBack }) {
  const rows = [
    [['Z'], 'Avancer'],
    [['S'], 'Reculer'],
    [['Q'], 'Déplacement latéral gauche'],
    [['D'], 'Déplacement latéral droit'],
    [['Clic gauche'], 'Jab (main gauche)'],
    [['Clic droit'], 'Cross (main droite)'],
    [['Shift'], 'Garde (maintenir)'],
    [['Espace'], 'Courir (maintenir)'],
    [['Souris'], 'Regarder et viser'],
    [['V'], 'Couper / activer le micro (en ligne)'],
    [['Échap'], 'Pause']
  ]
  return (
    <Overlay>
      <div className="w-full max-w-md border border-white/10 bg-neutral-950/95 p-8">
        <div className="mb-6 flex items-center gap-3 text-white">
          <Keyboard size={20} className="text-red-500" />
          <h2 className="text-xl font-black uppercase tracking-[0.25em]">Commandes</h2>
        </div>
        <div className="flex flex-col gap-2">
          {rows.map((r) => (
            <div key={r[1]} className="flex items-center justify-between border-b border-white/10 py-2 text-sm text-white/80">
              <span>{r[1]}</span>
              <Key>{r[0][0]}</Key>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-start gap-2 text-xs text-white/50">
          <Crosshair size={14} className="mt-0.5 shrink-0" />
          <span>Aucune assistance à la visée : suivez l'adversaire à la souris.</span>
        </div>
        <button className={btn + ' mt-6'} onClick={onBack}>
          <ArrowLeft size={18} />
          Retour
        </button>
      </div>
    </Overlay>
  )
}

function fmtTime(s) {
  const m = Math.floor(s / 60)
  const r = Math.floor(s % 60)
  return m + ':' + (r < 10 ? '0' : '') + r
}

export function EndScreen({ result, onReplay, onMenu, canReplay }) {
  const won = result.won
  const rows = [
    ['Frappes tentées', result.thrown],
    ['Frappes réussies', result.landed],
    ['Précision', result.accuracy.toFixed(0) + '%'],
    ['Dégâts infligés', Number(result.damage.toFixed(2))],
    ['Contre-attaques', result.counters],
    ['Durée du combat', fmtTime(result.duration)]
  ]
  return (
    <Overlay>
      <div className="w-full max-w-md border border-white/10 bg-neutral-950/95 p-8">
        <div className="mb-6 flex items-center gap-4">
          {won ? <Trophy size={40} className="text-amber-400" /> : <Skull size={40} className="text-red-500" />}
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-white/50">Fin du combat</div>
            <h2 className={'text-4xl font-black uppercase tracking-tight ' + (won ? 'text-amber-400' : 'text-red-500')}>{won ? 'Victoire' : 'Défaite'}</h2>
          </div>
        </div>
        <div className="mb-6 flex flex-col">
          {rows.map((r) => (
            <div key={r[0]} className="flex justify-between border-b border-white/10 py-2 text-sm">
              <span className="text-white/60">{r[0]}</span>
              <span className="font-bold tabular-nums text-white">{r[1]}</span>
            </div>
          ))}
        </div>
        {result.forfeit && <div className="mb-4 text-xs uppercase tracking-[0.2em] text-white/50">L'adversaire a quitté la partie</div>}
        <div className="flex flex-col gap-3">
          {canReplay && (
            <button className={btnPrimary} onClick={onReplay}>
              <RotateCcw size={18} />
              Rejouer
            </button>
          )}
          <button className={btn} onClick={onMenu}>
            <Home size={18} />
            Retour au menu
          </button>
        </div>
      </div>
    </Overlay>
  )
}

const inputClass =
  'w-full border border-white/15 bg-white/5 px-4 py-3 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-red-500'

export function AuthPanel({ onSubmit, onBack, error, busy }) {
  const [mode, setMode] = useState('register')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const submit = (e) => {
    e.preventDefault()
    if (!busy) onSubmit(mode, username.trim(), password)
  }
  const tab = (key, label) => (
    <button
      type="button"
      onClick={() => setMode(key)}
      className={
        'flex-1 border px-3 py-2 text-xs font-bold uppercase tracking-[0.2em] transition ' +
        (mode === key ? 'border-red-500 bg-red-600 text-white' : 'border-white/15 bg-white/5 text-white/60 hover:border-white/40')
      }
    >
      {label}
    </button>
  )
  return (
    <Overlay>
      <form onSubmit={submit} className="w-full max-w-sm border border-white/10 bg-neutral-950/95 p-8">
        <div className="mb-6 flex items-center gap-3 text-white">
          <User size={20} className="text-red-500" />
          <h2 className="text-xl font-black uppercase tracking-[0.25em]">Compte</h2>
        </div>
        <div className="mb-5 flex gap-2">
          {tab('register', 'Créer un compte')}
          {tab('login', 'Connexion')}
        </div>
        <div className="flex flex-col gap-3">
          <input
            className={inputClass}
            placeholder="Pseudo"
            value={username}
            autoFocus
            autoComplete="username"
            maxLength={16}
            onChange={(e) => setUsername(e.target.value)}
          />
          <input
            className={inputClass}
            type="password"
            placeholder="Mot de passe"
            value={password}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            maxLength={64}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error && <div className="mt-3 border border-red-500/40 bg-red-600/10 px-3 py-2 text-xs text-red-300">{error}</div>}
        <button type="submit" disabled={busy} className={btnPrimary + ' mt-5 justify-center disabled:opacity-60'}>
          {busy ? <Loader size={18} className="animate-spin" /> : <Check size={18} />}
          {mode === 'register' ? 'Créer et jouer' : 'Se connecter'}
        </button>
        <button type="button" className={btn + ' mt-3'} onClick={onBack}>
          <ArrowLeft size={18} />
          Retour
        </button>
      </form>
    </Overlay>
  )
}

export function OnlinePanel({ online, user, onCreate, onJoin, onBack }) {
  const [code, setCode] = useState('')
  const [copied, setCopied] = useState(false)
  const waiting = online.phase === 'waiting'
  const copy = () => {
    try {
      navigator.clipboard.writeText(online.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch (e) {
      setCopied(false)
    }
  }
  return (
    <Overlay>
      <div className="w-full max-w-sm border border-white/10 bg-neutral-950/95 p-8">
        <div className="mb-6 flex items-center gap-3 text-white">
          <Globe size={20} className="text-red-500" />
          <h2 className="text-xl font-black uppercase tracking-[0.25em]">En ligne</h2>
        </div>
        <div className="mb-5 text-xs uppercase tracking-[0.2em] text-white/50">Connecté : {user}</div>
        {waiting ? (
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="text-xs uppercase tracking-[0.25em] text-white/60">Code de la partie</div>
            <div className="flex items-center gap-3">
              <div className="border border-red-500 bg-red-600/10 px-6 py-3 text-4xl font-black tracking-[0.35em] text-white">{online.code}</div>
              <button onClick={copy} className="border border-white/20 p-3 text-white transition hover:border-red-500">
                {copied ? <Check size={18} /> : <Copy size={18} />}
              </button>
            </div>
            <div className="flex items-center gap-2 text-xs text-white/60">
              <Loader size={14} className="animate-spin" />
              En attente d'un adversaire...
            </div>
            <div className="text-xs text-white/40">Donnez ce code à votre ami pour qu'il rejoigne la partie.</div>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <button className={btnPrimary} onClick={onCreate}>
              <Swords size={18} />
              Créer une partie
            </button>
            <div className="flex items-center gap-3 text-xs uppercase tracking-[0.2em] text-white/30">
              <div className="h-px flex-1 bg-white/15" />
              ou
              <div className="h-px flex-1 bg-white/15" />
            </div>
            <div className="flex gap-2">
              <input
                className={inputClass + ' text-center font-bold uppercase tracking-[0.3em]'}
                placeholder="CODE"
                value={code}
                maxLength={5}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && code.length === 5) onJoin(code)
                }}
              />
              <button
                className="border border-red-500 bg-red-600 px-5 text-sm font-bold uppercase tracking-[0.2em] text-white transition hover:bg-red-500 disabled:opacity-40"
                disabled={code.length !== 5}
                onClick={() => onJoin(code)}
              >
                Rejoindre
              </button>
            </div>
          </div>
        )}
        {online.error && <div className="mt-4 border border-red-500/40 bg-red-600/10 px-3 py-2 text-xs text-red-300">{online.error}</div>}
        <button className={btn + ' mt-6'} onClick={onBack}>
          <ArrowLeft size={18} />
          {waiting ? 'Annuler' : 'Retour'}
        </button>
      </div>
    </Overlay>
  )
}

export function ReadyOverlay({ opponent, onGo, onLeave }) {
  return (
    <Overlay>
      <div className="w-full max-w-sm border border-white/10 bg-neutral-950/95 p-8 text-center">
        <div className="mb-2 text-xs uppercase tracking-[0.3em] text-white/50">Adversaire trouvé</div>
        <div className="mb-6 text-3xl font-black uppercase tracking-tight text-white">{opponent}</div>
        <button className={btnPrimary + ' justify-center'} onClick={onGo}>
          <Swords size={18} />
          Combattre
        </button>
        <button className={btn + ' mt-3'} onClick={onLeave}>
          <ArrowLeft size={18} />
          Quitter
        </button>
      </div>
    </Overlay>
  )
}

export function WaitOverlay({ text, onLeave }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/60">
      <div className="flex items-center gap-3 text-sm font-bold uppercase tracking-[0.3em] text-white">
        <Loader size={18} className="animate-spin text-red-500" />
        {text}
      </div>
      {onLeave && (
        <button className="border border-white/20 px-4 py-2 text-xs uppercase tracking-[0.2em] text-white/70 hover:border-red-500" onClick={onLeave}>
          Quitter
        </button>
      )}
    </div>
  )
}

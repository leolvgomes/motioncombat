import { ArrowLeft, Bot, Camera, Clock3, Focus, MoveUpRight, Settings, ShieldCheck, Swords, Trophy, Wrench } from 'lucide-react'
import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Brand } from '../components/ui/Brand'
import { CameraPanel } from '../features/camera/CameraPanel'
import type { CameraVariant } from '../features/camera/CameraPanel'
import { DiagnosticsPanel } from '../features/motion-tracking/DiagnosticsPanel'
import { RobotPanel } from '../features/robot/RobotPanel'
import { CareerPanel } from '../features/career/CareerPanel'
import { TrialPanel } from '../features/trials/TrialPanel'
import { GaragePanel } from '../features/customization/GaragePanel'
import { combatAudio } from '../features/audio/combat-audio'
import type { Replay } from '../engine/replay/replay'
import { useRobotName } from '../stores/profile-store'
import { ErrorBoundary } from './ErrorBoundary'
import { CombatMotionPanel } from '../features/motion-tracking/CombatMotionPanel'
import { HybridAnimationPanel } from '../features/robot/HybridAnimationPanel'
import { CombatPanel } from '../features/combat/CombatPanel'
import { matchRuntime } from '../features/combat/match-runtime'
import { useInMatch } from '../features/combat/use-in-match'
import { SettingsDialog, useSettingsDialog } from '../features/settings/SettingsDialog'

const VERSION = '0.11.3'

type Screen = 'menu' | 'arena' | 'lab' | 'garage' | 'career'
type Section = Exclude<Screen, 'menu'>

const sections: readonly { id: Section; label: string; note: string; Icon: LucideIcon }[] = [
  { id: 'arena', label: 'Jogar', note: 'Luta rápida, circuito ou treino', Icon: Swords },
  { id: 'garage', label: 'Garagem', note: 'Monte o seu robô', Icon: Wrench },
  { id: 'career', label: 'Carreira', note: 'Ranking, combos e replays', Icon: Trophy },
  { id: 'lab', label: 'Laboratório', note: 'Teste a câmera e os gestos', Icon: Bot },
]

const guideSteps = [
  { number: '01', Icon: Camera, title: 'Conecte e calibre', description: 'Para controlar seu robô, ative a webcam e calibre sua postura neutra e a guarda.' },
  { number: '02', Icon: Focus, title: 'Assuma sua guarda', description: 'Mantenha braços e tronco visíveis. Faça um soco de cada vez e retorne à guarda.' },
  { number: '03', Icon: MoveUpRight, title: 'Entre no ringue', description: 'Comece pelo treino guiado, depois escolha uma luta rápida ou o circuito. Sem webcam, assista à demonstração entre duas IAs.' },
]

function Guide() {
  return <section className="getting-started" aria-labelledby="guide-title">
    <div className="guide-heading"><div><div className="section-eyebrow">COMECE POR AQUI</div><h2 id="guide-title">Pronto para sincronizar?</h2></div><span className="guide-duration"><Clock3 size={13} />Menos de um minuto para começar</span></div>
    <div className="guide-steps">{guideSteps.map(({ number, Icon, title, description }) => <article className="guide-step" key={number}><div className="guide-icon"><Icon size={21} strokeWidth={1.5} /></div><div><span className="step-number">PASSO {number}</span><h3>{title}</h3><p>{description}</p></div></article>)}</div>
    <div className="guide-lighting"><span className="lighting-symbol" aria-hidden="true">✳</span>Uma boa iluminação e um fundo livre ajudam o rastreamento.</div>
  </section>
}

function MainMenu({ onOpen, onSettings }: { onOpen: (section: Section) => void; onSettings: () => void }) {
  const robotName = useRobotName()
  return <section className="main-menu" aria-labelledby="menu-title">
    <button className="menu-gear" type="button" onClick={onSettings} aria-label="Configurações" title="Configurações"><Settings size={22} aria-hidden="true" /></button>
    <div className="menu-card">
      <div className="menu-logo"><Brand /></div>
      <h1 id="menu-title" className="menu-title">Seu corpo.<br /><span>Seu controle.</span></h1>
      <p className="menu-pilot">Piloto: <strong>{robotName}</strong></p>
      <nav className="menu-buttons" aria-label="Menu principal">
        {sections.map(({ id, label, note, Icon }) => <button key={id} type="button" className={`menu-button ${id === 'arena' ? 'is-primary' : ''}`} onClick={() => onOpen(id)}>
          <Icon size={id === 'arena' ? 28 : 22} aria-hidden="true" /><span><strong>{label}</strong><small>{note}</small></span>
        </button>)}
        <button type="button" className="menu-button is-settings" onClick={onSettings}><Settings size={22} aria-hidden="true" /><span><strong>Configurações</strong><small>Som, efeitos, gráficos e webcam</small></span></button>
      </nav>
    </div>
    <footer className="menu-footer"><ShieldCheck size={14} aria-hidden="true" />Seu movimento fica com você: processamento local, sem gravação ou envio de vídeo.<span>v{VERSION}</span></footer>
  </section>
}

function Game() {
  const [screen, setScreen] = useState<Screen>('menu')
  const inMatch = useInMatch()
  const showSettings = useSettingsDialog((state) => state.show)
  const current = sections.find(({ id }) => id === screen)
  const go = (next: Screen) => {
    if (next === screen) return
    if (screen === 'arena') matchRuntime.suspend('view')
    setScreen(next)
    window.scrollTo(0, 0)
  }
  const watchReplay = (replay: Replay) => {
    combatAudio.unlock()
    if (matchRuntime.startReplay(replay)) setScreen('arena')
  }
  // One camera session serves every screen, so the panel never unmounts; outside the arena and the lab it only hides.
  const cameraVariant: CameraVariant = screen === 'lab' ? 'full' : screen === 'arena' ? inMatch ? 'pip' : 'setup' : 'hidden'

  return <div className={`game-shell is-${screen}`}>
    {screen === 'menu' ? <MainMenu onOpen={go} onSettings={showSettings} />
      : inMatch ? null
        : <header className="screen-bar">
          <button className="screen-back" type="button" onClick={() => go('menu')}><ArrowLeft size={18} aria-hidden="true" />Menu</button>
          <h1 className="screen-title">{current?.label}</h1>
          <button className="menu-gear" type="button" onClick={showSettings} aria-label="Configurações" title="Configurações"><Settings size={20} aria-hidden="true" /></button>
        </header>}

    <main className="screen-content" id="conteudo">
      {screen === 'lab' && <Guide />}
      <div className={`laboratory-grid robot-laboratory combat-workspace-grid ${screen === 'arena' ? 'is-arena' : screen === 'lab' ? '' : 'is-single'}`}>
        {screen === 'arena' && <CombatPanel />}
        {screen === 'garage' && <GaragePanel />}
        {screen === 'career' && <CareerPanel onWatch={watchReplay} />}
        <CameraPanel variant={cameraVariant} />
        {screen === 'lab' && <RobotPanel />}
        {screen === 'lab' && <HybridAnimationPanel />}
        {screen === 'lab' && <CombatMotionPanel />}
        {screen === 'lab' && <TrialPanel />}
        {screen === 'lab' && <DiagnosticsPanel />}
      </div>
      {screen === 'arena' && !inMatch && <Guide />}
    </main>
    <SettingsDialog />
  </div>
}

export function App() {
  return <ErrorBoundary><Game /></ErrorBoundary>
}

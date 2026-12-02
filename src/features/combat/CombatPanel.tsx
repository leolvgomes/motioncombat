import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { ArrowLeft, CircleAlert, Film, Gauge, GraduationCap, LoaderCircle, Maximize, Minimize, Pause, Play, RotateCcw, Settings, ShieldCheck, SkipForward, Swords, Trophy, X } from 'lucide-react'
import { rankRecords } from '../../engine/career/career'
import { CIRCUIT, circuitOpponent } from '../../engine/career/circuit'
import type { CircuitOutcome } from '../../engine/career/circuit'
import { DIFFICULTY_RULES, opponentProfile, rivalName } from '../../engine/combat/opponents'
import type { Difficulty, RivalId } from '../../engine/combat/opponents'
import type { TutorialView } from '../../engine/tutorial/tutorial'
import { comboById } from '../../engine/combat/combos'
import { useCareerStore } from '../../stores/career-store'
import { useMatchStore } from '../../stores/match-store'
import { useLabStore } from '../../stores/lab-store'
import { useProfileStore, useRobotName } from '../../stores/profile-store'
import { useProgressStore } from '../../stores/progress-store'
import { useReplayStore } from '../../stores/replay-store'
import { useRobotStore } from '../../stores/robot-store'
import { useSettingsStore } from '../../stores/settings-store'
import type { ComboEvent, CombatSnapshot, FighterId, FighterStats, ImpactEvent, PauseReason } from '../../types/combat'
import { combatAudio, cueFighter, cueForEvent } from '../audio/combat-audio'
import { sanitizeName } from '../customization/catalog'
import { announcementForEvent } from './announcements'
import type { FighterNames } from './announcements'
import { ReplayControls } from '../replay/ReplayControls'
import { matchRuntime } from './match-runtime'
import { CombatHud } from './CombatHud'
import { MatchSetup } from './MatchSetup'
import { QualityAdvisor } from './quality-advisor'
import { useInMatch } from './use-in-match'
import { useSettingsDialog } from '../settings/SettingsDialog'

const ArenaCanvas = lazy(() => import('../arena/ArenaCanvas'))

const pauseMessages: Record<PauseReason, string> = {
  manual: 'Retome quando estiver pronto.',
  tracking: 'Volte para a frente da câmera e faça a guarda. A luta continua sozinha, sem precisar do mouse.',
  view: 'A partida foi suspensa ao interromper a visualização da arena.',
  hidden: 'A partida foi suspensa enquanto a página ficou em segundo plano.',
}

const statisticRows: readonly { key: keyof FighterStats; label: string }[] = [
  { key: 'attacks', label: 'Golpes iniciados' },
  { key: 'hits', label: 'Acertos sem bloqueio' },
  { key: 'blocks', label: 'Bloqueios realizados' },
  { key: 'dodges', label: 'Esquivas bem-sucedidas' },
  { key: 'damage', label: 'Dano causado' },
  { key: 'combos', label: 'Combos concluídos' },
  { key: 'bestStreak', label: 'Maior sequência de acertos' },
]

class ArenaBoundary extends Component<{ children: ReactNode; onRetry: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error, info: ErrorInfo) {
    matchRuntime.suspend('view')
    matchRuntime.setSceneFps(null)
    console.error('Erro na arena 3D:', error, info.componentStack)
  }
  render() {
    if (this.state.failed) return <div className="arena-renderer-error" role="alert"><CircleAlert size={26} aria-hidden="true" /><strong>A visualização da arena foi interrompida</strong><p>Verifique a aceleração gráfica do navegador e tente abrir a cena novamente. A câmera continua disponível.</p><button type="button" onClick={this.props.onRetry}>Reabrir arena</button></div>
    return this.props.children
  }
}

function currentNames(): FighterNames {
  const name = useReplayStore.getState().playback?.meta.name ?? sanitizeName(useProfileStore.getState().name)
  return { player: name, opponent: rivalName(useMatchStore.getState().rival) }
}

function rivalLabel(rival: RivalId, difficulty: Difficulty, demo: boolean): string {
  if (rival === 'sparring') return 'ROBÔ DE TREINO'
  const style = opponentProfile(rival).style.toLocaleUpperCase('pt-BR')
  return demo ? `${style} · IA` : `${style} · ${DIFFICULTY_RULES[difficulty].label.toLocaleUpperCase('pt-BR')}`
}

function circuitLine(outcome: CircuitOutcome, next: RivalId | null, difficulty: Difficulty): string {
  switch (outcome) {
    case 'advanced': return `Luta vencida! Próximo adversário: ${next ? rivalName(next) : ''}.`
    case 'retry': return 'Empate: esta luta do circuito se repete.'
    case 'champion': return `Campeão do circuito no ${DIFFICULTY_RULES[difficulty].label}!`
    case 'eliminated': return 'Fim do circuito. Comece outro quando quiser.'
  }
}

function TrainingCard({ view }: { view: TutorialView }) {
  const { step } = view
  return <div className={`combat-training ${view.completed || view.finished ? 'is-complete' : ''}`} role="status">
    <span><GraduationCap size={13} aria-hidden="true" />TREINO GUIADO · {view.finished ? 'CONCLUÍDO' : `${view.index + 1} DE ${view.total}`}</span>
    <h3>{view.finished ? 'Treino concluído!' : step.title}</h3>
    <p>{view.finished ? 'Continue praticando à vontade ou encerre o treino.' : view.completed ? 'Muito bem!' : step.instruction}</p>
    {!view.finished && step.goal > 1 && <div className="combat-training-count" aria-label={`${view.count} de ${step.goal}`}>{Array.from({ length: step.goal }, (_, index) => <span key={index} className={index < view.count ? 'is-done' : ''} />)}</div>}
    {view.note && <small>{view.note}</small>}
  </div>
}

function winnerLabel(snapshot: CombatSnapshot, names: FighterNames): string {
  if (snapshot.winner === 'draw') return 'Partida empatada'
  if (snapshot.winner === null) return ''
  return snapshot.mode === 'webcam' && snapshot.winner === 'player' ? `Vitória de ${names.player}` : `${names[snapshot.winner]} venceu`
}

const impactNouns = { straight: 'soco', hook: 'cruzado', uppercut: 'uppercut' } as const

function impactLabel(impact: ImpactEvent, names: FighterNames): string {
  const attacker = names[impact.attacker]
  const defender = names[impact.attacker === 'player' ? 'opponent' : 'player']
  const damage = Number.isInteger(impact.damage) ? impact.damage : impact.damage.toFixed(1)
  if (impact.result === 'hit') return `${attacker} conectou ${impactNouns[impact.kind]} · ${damage} de dano`
  if (impact.result === 'blocked') return `${defender} bloqueou${impact.damage > 0 ? ` · ${damage} de dano` : ''}`
  if (impact.result === 'dodged') return `${defender} esquivou`
  return `${attacker} golpeou fora de alcance`
}

/** Plays procedural cues for simulation events and follows the sound preferences. Leaving the arena silences it. */
function useCombatAudio() {
  const soundEnabled = useSettingsStore((state) => state.soundEnabled)
  const volume = useSettingsStore((state) => state.volume)
  useEffect(() => { combatAudio.configure(soundEnabled, volume) }, [soundEnabled, volume])
  useEffect(() => {
    const unsubscribe = matchRuntime.subscribe((event) => {
      const cue = cueForEvent(event, matchRuntime.snapshot.mode)
      if (cue) combatAudio.play(cue, cueFighter(event))
    })
    const onVisibility = () => { if (document.hidden) combatAudio.suspend(); else combatAudio.resume() }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisibility)
      combatAudio.suspend()
    }
  }, [])
}

/** Polite live-region text. A trailing no-break space lets an identical message be announced again. */
function useMatchAnnouncer(): string {
  const [message, setMessage] = useState('')
  useEffect(() => matchRuntime.subscribe((event) => {
    const text = announcementForEvent(event, currentNames())
    if (!text) return
    // A combo always follows its finishing hit; keep both in the same announcement.
    if (event.type === 'combo') setMessage((previous) => `${previous.trim()} ${text}`)
    else setMessage((previous) => previous === text ? `${text}\u00a0` : text)
  }), [])
  return message
}

/** Browser full screen for the whole page, so the fight overlay keeps the webcam corner and the settings window. */
function useFullscreen(): [boolean, boolean, () => void] {
  const [active, setActive] = useState(false)
  const supported = typeof document !== 'undefined' && document.fullscreenEnabled === true
  useEffect(() => {
    const update = () => setActive(document.fullscreenElement !== null)
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [])
  const toggle = () => {
    const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
    void request.catch(() => undefined)
  }
  return [supported, active, toggle]
}

export function CombatPanel() {
  const snapshot = useMatchStore((state) => state.snapshot)
  const sceneFps = useMatchStore((state) => state.sceneFps)
  const canFight = useMatchStore((state) => state.canFight)
  const autoResume = useMatchStore((state) => state.autoResume)
  const armed = useMatchStore((state) => state.armed)
  const canArm = useMatchStore((state) => state.canArm)
  const kind = useMatchStore((state) => state.kind)
  const rival = useMatchStore((state) => state.rival)
  const difficulty = useMatchStore((state) => state.difficulty)
  const training = useMatchStore((state) => state.training)
  const circuitOutcome = useMatchStore((state) => state.circuitOutcome)
  const circuitRun = useProgressStore((state) => state.circuit.run)
  const playback = useReplayStore((state) => state.playback)
  const replays = useReplayStore((state) => state.replays)
  const records = useCareerStore((state) => state.records)
  const cameraRunning = useLabStore((state) => state.session.status === 'running')
  const robotName = useRobotName()
  const replaying = playback !== null
  const names: FighterNames = { player: playback?.meta.name ?? robotName, opponent: rivalName(rival) }
  const quality = useRobotStore((state) => state.quality)
  const setQuality = useRobotStore((state) => state.setQuality)
  const soundEnabled = useSettingsStore((state) => state.soundEnabled)
  const setSoundEnabled = useSettingsStore((state) => state.setSoundEnabled)
  const showSettings = useSettingsDialog((state) => state.show)
  const inMatch = useInMatch()
  const [fullscreenSupported, fullscreen, toggleFullscreen] = useFullscreen()
  const announcement = useMatchAnnouncer()
  useCombatAudio()
  const advisor = useRef(new QualityAdvisor())
  const [suggestLight, setSuggestLight] = useState(false)
  const [suggestionDismissed, setSuggestionDismissed] = useState(false)
  useEffect(() => {
    if (quality === 'light') setSuggestLight(false)
    if (advisor.current.observe(sceneFps, quality)) setSuggestLight(true)
  }, [sceneFps, quality])
  const [arenaAttempt, setArenaAttempt] = useState(0)
  const [visibleImpact, setVisibleImpact] = useState<ImpactEvent | null>(null)
  const impactId = snapshot.lastImpact?.id
  useEffect(() => {
    setVisibleImpact(snapshot.lastImpact)
    if (!snapshot.lastImpact) return
    const timer = window.setTimeout(() => setVisibleImpact(null), 1800)
    return () => window.clearTimeout(timer)
  }, [impactId])

  // The fight takes the whole window; the page behind it stops scrolling, and leaving the fight leaves full screen.
  useEffect(() => {
    document.documentElement.classList.toggle('is-in-match', inMatch)
    if (!inMatch && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    return () => document.documentElement.classList.remove('is-in-match')
  }, [inMatch])

  // Fighting-game calls over the ring: "LUTE!" when a round starts, "NOCAUTE!" on a knockout. The knockout
  // call lasts through the slow motion, holding back the round result so the replayed blow stays in view.
  const [fightCall, setFightCall] = useState<{ id: number; text: string; knockout: boolean } | null>(null)
  useEffect(() => {
    let timer = 0
    let sequence = 0
    const unsubscribe = matchRuntime.subscribe((event) => {
      const text = event.type === 'fight' && useMatchStore.getState().kind !== 'training' ? 'LUTE!' : event.type === 'round-end' && event.knockout ? 'NOCAUTE!' : null
      if (!text) return
      window.clearTimeout(timer)
      const knockout = text === 'NOCAUTE!'
      setFightCall({ id: ++sequence, text, knockout })
      timer = window.setTimeout(() => setFightCall(null), knockout ? 2300 : 950)
    })
    return () => { unsubscribe(); window.clearTimeout(timer) }
  }, [])

  const [visibleSpecial, setVisibleSpecial] = useState<{ id: number; fighter: FighterId } | null>(null)
  useEffect(() => {
    let timer = 0
    let sequence = 0
    const unsubscribe = matchRuntime.subscribe((event) => {
      if (event.type !== 'special') return
      window.clearTimeout(timer)
      setVisibleSpecial({ id: ++sequence, fighter: event.fighter })
      timer = window.setTimeout(() => setVisibleSpecial(null), 1500)
    })
    return () => { unsubscribe(); window.clearTimeout(timer) }
  }, [])

  const [visibleCombo, setVisibleCombo] = useState<ComboEvent | null>(null)
  const comboId = snapshot.lastCombo?.id
  useEffect(() => {
    setVisibleCombo(snapshot.lastCombo)
    if (!snapshot.lastCombo) return
    const timer = window.setTimeout(() => setVisibleCombo(null), 2200)
    return () => window.clearTimeout(timer)
  }, [comboId])

  const demo = snapshot.mode === 'demo'
  const ready = snapshot.phase === 'ready'
  const finished = snapshot.phase === 'finished'
  const paused = snapshot.pauseReason !== null && !ready && !finished
  const matchReplay = finished && !replaying ? replays.find(({ meta }) => meta.id === matchRuntime.currentMatchId) : undefined
  const matchRecord = finished && !replaying && !demo ? records.find(({ id }) => id === matchRuntime.currentMatchId) : undefined
  const rankPosition = matchRecord ? rankRecords(records).findIndex(({ id }) => id === matchRecord.id) + 1 : 0
  const sceneAvailable = sceneFps !== null && Number.isFinite(sceneFps) && sceneFps > 0
  const resumeAvailable = sceneAvailable && (demo || canFight)
  const startLabel = kind === 'training' ? 'Começar treino' : kind === 'circuit' ? circuitRun ? `Lutar: ${circuitRun.stage + 1}ª luta do circuito` : 'Começar circuito' : 'Lutar'
  const againLabel = kind === 'quick' ? 'Revanche' : kind === 'circuit' ? circuitRun ? circuitOutcome === 'retry' ? 'Lutar de novo' : 'Próxima luta' : 'Novo circuito' : startLabel
  const outcomeLine = finished && !demo && !replaying && circuitOutcome ? circuitLine(circuitOutcome, circuitRun ? circuitOpponent(circuitRun) : null, difficulty) : null
  const preparation = !sceneAvailable ? 'Aguarde a arena 3D carregar.'
    : !cameraRunning ? 'Ligue a webcam ao lado para lutar com o corpo.'
      : !canArm ? 'Calibre seus movimentos ao lado para liberar a luta.'
        : 'Tudo pronto. Ao começar, assuma a guarda na frente da câmera.'

  // Every match command is a user gesture, the moment browsers allow audio to start.
  const command = (action: () => unknown) => () => { combatAudio.unlock(); action() }
  const toggleSound = () => {
    if (!soundEnabled) combatAudio.unlock()
    setSoundEnabled(!soundEnabled)
  }
  const togglePause = () => {
    if (replaying) { combatAudio.unlock(); matchRuntime.toggleReplay(); return }
    if (ready || finished) return
    if (!paused) matchRuntime.pause()
    else if (resumeAvailable) { combatAudio.unlock(); matchRuntime.resume() }
  }
  // The settings window stops a running fight, so a change never costs the player a round.
  const openSettings = () => {
    if (!replaying && snapshot.phase === 'fighting' && !paused) matchRuntime.pause()
    showSettings()
  }
  const leave = () => { if (armed) matchRuntime.disarm(); else matchRuntime.reset() }
  const shortcuts = useRef({ togglePause, toggleSound, toggleFullscreen, inMatch })
  shortcuts.current = { togglePause, toggleSound, toggleFullscreen, inMatch }
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.target instanceof Element && event.target.closest('input, select, textarea, dialog, [contenteditable="true"]')) return
      const key = event.key.toLowerCase()
      if (key === 'p') { event.preventDefault(); shortcuts.current.togglePause() }
      else if (key === 'm') { event.preventDefault(); shortcuts.current.toggleSound() }
      else if (key === 'f' && shortcuts.current.inMatch) { event.preventDefault(); shortcuts.current.toggleFullscreen() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const live = !replaying && !armed && !ready && !finished
  const overlays = !ready && !finished && (!paused || replaying)

  return <section className={`combat-panel ${inMatch ? 'is-in-match' : 'is-setup'}`} aria-labelledby="combat-arena-title">
    {inMatch ? <h2 id="combat-arena-title" className="sr-only">Arena de combate</h2>
      : <header className="combat-panel-heading"><div><span className="panel-eyebrow"><Swords size={13} aria-hidden="true" />PREPARAÇÃO</span><h2 id="combat-arena-title">Monte sua luta</h2></div></header>}

    <div className="combat-stage">
      <ArenaBoundary key={arenaAttempt} onRetry={() => setArenaAttempt((attempt) => attempt + 1)}>
        <Suspense fallback={<div className="arena-renderer-error" role="status"><LoaderCircle className="spinning" size={28} aria-hidden="true" /><strong>Preparando a arena</strong><p>Iniciando a visualização 3D neste dispositivo.</p></div>}><ArenaCanvas /></Suspense>
      </ArenaBoundary>
      {inMatch && <CombatHud snapshot={snapshot} names={names} replay={replaying} training={training !== null} rivalLabel={rivalLabel(rival, difficulty, demo && !ready)} />}
      {armed && !replaying ? <div className="combat-stage-banner" role="status"><ShieldCheck size={26} aria-hidden="true" /><h3>Vá para a sua posição</h3><p>Fique de corpo visível na câmera e faça a guarda. A contagem de 3 s começa quando ela for reconhecida.</p>{autoResume !== null ? <><div className="combat-auto-resume" aria-hidden="true"><span style={{ transform: `scaleX(${autoResume})` }} /></div><small>Guarda reconhecida · mantenha para começar</small></> : <small>{canFight ? 'Corpo visível · levante a guarda' : 'Procurando seu corpo na câmera'}</small>}</div> : null}
      {ready && !armed && !replaying && <div className="combat-lobby-copy"><span>{names.player} × {names.opponent}</span>{kind === 'training'
        ? <><h3>Aprenda no ringue.<br />Um golpe de cada vez.</h3><p>O robô de treino espera você. Cada etapa avança quando a câmera reconhece o movimento.</p></>
        : kind === 'circuit' ? <><h3>{CIRCUIT.length} adversários.<br />Um campeão.</h3><p>Vença cada luta para avançar. Uma derrota encerra o circuito.</p></>
          : <><h3>Seu movimento.<br />Seu lugar no ringue.</h3><p>Enfrente {names.opponent} em uma melhor de três.</p></>}</div>}
      {training && !paused && !ready && snapshot.phase !== 'countdown' && <TrainingCard view={training} />}
      {replaying ? null : paused ? <div className="combat-stage-banner" role="status"><Pause size={23} aria-hidden="true" /><h3>{snapshot.pauseReason === 'manual' ? 'Combate pausado' : snapshot.pauseReason === 'tracking' ? 'Você saiu do quadro' : 'Pausa de segurança'}</h3><p>{snapshot.pauseReason ? pauseMessages[snapshot.pauseReason] : ''}</p>{snapshot.pauseReason === 'tracking' && autoResume !== null ? <><div className="combat-auto-resume" aria-hidden="true"><span style={{ transform: `scaleX(${autoResume})` }} /></div><small>Guarda reconhecida · mantenha para voltar</small></> : <button className="combat-primary-action" type="button" disabled={!resumeAvailable} aria-keyshortcuts="P" onClick={command(() => matchRuntime.resume())}><Play size={14} aria-hidden="true" />Retomar</button>}</div>
        : snapshot.phase === 'countdown' ? <div className="combat-countdown"><span>{training ? 'TREINO GUIADO' : `ROUND ${snapshot.round}`} · {demo ? 'DEMONSTRAÇÃO' : 'PREPARE A GUARDA'}</span><strong>{Math.max(1, Math.ceil(snapshot.countdown))}</strong></div>
          : fightCall?.knockout ? null
          : snapshot.phase === 'round-over' ? <div className="combat-stage-banner is-outcome"><ShieldCheck size={26} aria-hidden="true" /><h3>{snapshot.roundWinner === 'draw' ? 'Round empatado' : `${snapshot.roundWinner ? names[snapshot.roundWinner] : ''} venceu o round`}</h3><p>Placar {snapshot.playerWins} × {snapshot.opponentWins}</p><small>{snapshot.betweenRoundsLeft > 0 ? `Próximo round em ${Math.ceil(snapshot.betweenRoundsLeft)} s` : 'Preparando o próximo round'}</small></div>
            : finished && !armed && <div className={`combat-stage-banner is-outcome is-result ${snapshot.winner === 'player' ? 'is-victory' : ''}`}><Trophy size={30} aria-hidden="true" /><span>{demo ? 'DEMONSTRAÇÃO CONCLUÍDA' : 'RESULTADO DA PARTIDA'}</span><h3>{winnerLabel(snapshot, names)}</h3><p>Placar final <strong>{snapshot.playerWins} × {snapshot.opponentWins}</strong></p>{outcomeLine && <p className="combat-circuit-outcome">{outcomeLine}</p>}{matchRecord && <small>{matchRecord.score} pontos{rankPosition > 0 ? ` · ${rankPosition}º no ranking local` : ''}</small>}
              <div className="combat-result-actions">
                <button className="combat-primary-action" type="button" disabled={!sceneAvailable || !demo && !canArm} onClick={command(() => demo ? matchRuntime.start('demo') : matchRuntime.arm())}><RotateCcw size={14} aria-hidden="true" />{demo ? 'Outra demonstração' : againLabel}</button>
                {matchReplay && <button className="combat-secondary-action" type="button" disabled={!sceneAvailable} onClick={command(() => matchRuntime.startReplay(matchReplay))}><Film size={14} aria-hidden="true" />Ver replay</button>}
                <button className="combat-secondary-action" type="button" onClick={() => matchRuntime.reset()}><ArrowLeft size={14} aria-hidden="true" />Voltar à preparação</button>
              </div>
              {!demo && !canArm && <small>Ligue a webcam e calibre para lutar de novo.</small>}
              <details className="combat-results"><summary>Estatísticas da partida</summary><table><thead><tr><th scope="col">Desempenho</th><th scope="col">{names.player}</th><th scope="col">{names.opponent}</th></tr></thead><tbody>{statisticRows.map(({ key, label }) => <tr key={key}><th scope="row">{label}</th><td>{key === 'damage' ? Math.round(snapshot.playerStats[key] * 10) / 10 : snapshot.playerStats[key]}</td><td>{key === 'damage' ? Math.round(snapshot.opponentStats[key] * 10) / 10 : snapshot.opponentStats[key]}</td></tr>)}</tbody></table>{demo && <p>Duas IAs em demonstração. Não contam para a carreira.</p>}</details>
            </div>}
      {/* Visual toast only; the live region below narrates the same events once. */}
      {fightCall && !replaying && <div key={fightCall.id} className={`combat-fight-call ${fightCall.knockout ? 'is-knockout' : ''}`} aria-hidden="true">{fightCall.text}</div>}
      {visibleImpact && overlays && <div className={`combat-impact is-${visibleImpact.result}`} aria-hidden="true">{impactLabel(visibleImpact, names)}</div>}
      {visibleCombo && overlays && <div className={`combat-combo ${visibleCombo.fighter === 'opponent' ? 'is-opponent' : ''}`} aria-hidden="true"><span>{names[visibleCombo.fighter]}</span><strong>{comboById(visibleCombo.combo).name}</strong><small>COMBO · +{visibleCombo.bonus} DE DANO</small></div>}
      {visibleSpecial && overlays && <div key={visibleSpecial.id} className={`combat-special ${visibleSpecial.fighter === 'opponent' ? 'is-opponent' : ''}`} aria-hidden="true"><small>{names[visibleSpecial.fighter]}</small><strong>SOBRECARGA</strong></div>}
      <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
      {inMatch && !replaying && demo && !ready && <div className="combat-source-badge is-demo">Demonstração · IA × IA</div>}
      {suggestLight && !suggestionDismissed && quality === 'balanced' && <div className="combat-quality-hint" role="status"><Gauge size={15} aria-hidden="true" /><p>A arena está abaixo de 42 FPS. A qualidade Leve reduz resolução e sombras.</p><button type="button" className="combat-secondary-action" onClick={() => setQuality('light')}>Usar qualidade Leve</button><button type="button" className="combat-hint-dismiss" aria-label="Dispensar sugestão de qualidade" onClick={() => setSuggestionDismissed(true)}><X size={14} aria-hidden="true" /></button></div>}
      {inMatch && <div className="combat-toolbar" role="toolbar" aria-label="Controles da luta">
        {live && (paused
          ? <button className="combat-toolbar-button is-primary" type="button" disabled={!resumeAvailable} aria-keyshortcuts="P" onClick={command(() => matchRuntime.resume())}><Play size={15} aria-hidden="true" />Retomar</button>
          : <button className="combat-toolbar-button" type="button" aria-keyshortcuts="P" onClick={() => matchRuntime.pause()}><Pause size={15} aria-hidden="true" />Pausar</button>)}
        {live && training && !training.finished && <button className="combat-toolbar-button" type="button" onClick={() => matchRuntime.skipTrainingStep()}><SkipForward size={15} aria-hidden="true" />Pular etapa</button>}
        <button className="combat-toolbar-button is-icon" type="button" aria-label="Configurações" title="Configurações" onClick={openSettings}><Settings size={17} aria-hidden="true" /></button>
        {fullscreenSupported && <button className="combat-toolbar-button is-icon" type="button" aria-pressed={fullscreen} aria-keyshortcuts="F" aria-label={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'} title={fullscreen ? 'Sair da tela cheia (F)' : 'Tela cheia (F)'} onClick={toggleFullscreen}>{fullscreen ? <Minimize size={17} aria-hidden="true" /> : <Maximize size={17} aria-hidden="true" />}</button>}
        {!finished && !replaying && <button className="combat-toolbar-button is-exit" type="button" onClick={leave}><X size={15} aria-hidden="true" />{armed ? 'Cancelar' : training ? 'Encerrar treino' : 'Sair da luta'}</button>}
      </div>}
      {replaying && <div className="combat-replay-dock"><ReplayControls playback={playback} /></div>}
    </div>

    {!inMatch && <div className="combat-setup">
      <MatchSetup disabled={!sceneAvailable} />
      <div className="combat-start">
        <p className="combat-readiness" role="status"><ShieldCheck size={14} aria-hidden="true" />{preparation}</p>
        <button className="combat-primary-action is-start" type="button" disabled={!canArm || !sceneAvailable} onClick={command(() => matchRuntime.arm())}><Swords size={18} aria-hidden="true" />{startLabel}</button>
        <button className="combat-secondary-action" type="button" disabled={!sceneAvailable} onClick={command(() => matchRuntime.start('demo'))}><Play size={14} aria-hidden="true" />Assistir demonstração (IA × IA)</button>
      </div>
    </div>}
  </section>
}

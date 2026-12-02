import { useEffect, useRef } from 'react'
import { ChevronDown, Keyboard, Settings, Volume2, VolumeX, X } from 'lucide-react'
import { create } from 'zustand'
import { Toggle } from '../../components/ui/Toggle'
import { useLabStore } from '../../stores/lab-store'
import type { Resolution } from '../../stores/lab-store'
import { useMatchStore } from '../../stores/match-store'
import { useRobotStore } from '../../stores/robot-store'
import type { RobotQuality } from '../../stores/robot-store'
import { useSettingsStore } from '../../stores/settings-store'
import { combatAudio } from '../audio/combat-audio'
import { useReducedMotion } from './use-reduced-motion'

interface SettingsDialogStore { open: boolean; show: () => void; hide: () => void }

/** Whether the settings window is open. The gear in the header and the one over the fight both open it. */
export const useSettingsDialog = create<SettingsDialogStore>((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}))

/** Sound, effects, graphics and camera preferences, in one window. */
export function SettingsDialog() {
  const open = useSettingsDialog((state) => state.open)
  const hide = useSettingsDialog((state) => state.hide)
  const dialog = useRef<HTMLDialogElement>(null)
  const { soundEnabled, volume, effectsEnabled, shakeEnabled, cinematicEnabled, bloomEnabled, setSoundEnabled, setVolume, setEffectsEnabled, setShakeEnabled, setCinematicEnabled, setBloomEnabled } = useSettingsStore()
  const quality = useRobotStore((state) => state.quality)
  const setQuality = useRobotStore((state) => state.setQuality)
  const sceneFps = useMatchStore((state) => state.sceneFps)
  const showSkeleton = useLabStore((state) => state.showSkeleton)
  const mirrored = useLabStore((state) => state.mirrored)
  const toggleSkeleton = useLabStore((state) => state.toggleSkeleton)
  const toggleMirror = useLabStore((state) => state.toggleMirror)
  const resolution = useLabStore((state) => state.resolution)
  const setResolution = useLabStore((state) => state.setResolution)
  const cameraBusy = useLabStore((state) => state.session.status !== 'idle' && state.session.status !== 'error')
  const reducedMotion = useReducedMotion()
  const volumePercent = Math.round(volume * 100)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    else if (!open && element.open) element.close()
  }, [open])

  const toggleSound = () => {
    if (!soundEnabled) combatAudio.unlock()
    setSoundEnabled(!soundEnabled)
  }

  return <dialog ref={dialog} className="settings-dialog" aria-labelledby="settings-title" onClose={hide}
    onClick={(event) => { if (event.target === event.currentTarget) hide() }}>
    <div className="settings-body">
      <header className="settings-heading">
        <h2 id="settings-title"><Settings size={18} aria-hidden="true" />Configurações</h2>
        <button type="button" className="settings-close" aria-label="Fechar configurações" onClick={hide}><X size={18} aria-hidden="true" /></button>
      </header>

      <section className="settings-group" aria-labelledby="settings-sound">
        <h3 id="settings-sound">Som</h3>
        <button type="button" className={`combat-sound-toggle ${soundEnabled ? 'is-on' : ''}`} aria-pressed={soundEnabled} onClick={toggleSound}>{soundEnabled ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}{soundEnabled ? 'Som ligado' : 'Som desligado'}</button>
        <label className="combat-volume"><span>Volume</span><input type="range" min={0} max={100} step={5} value={volumePercent} disabled={!soundEnabled} aria-valuetext={`${volumePercent}%`} onChange={(event) => setVolume(Number(event.target.value) / 100)} /><output aria-hidden="true">{volumePercent}%</output></label>
      </section>

      <section className="settings-group" aria-labelledby="settings-effects">
        <h3 id="settings-effects">Efeitos</h3>
        <Toggle label="Faíscas de impacto" checked={effectsEnabled} onChange={() => setEffectsEnabled(!effectsEnabled)} />
        <Toggle label="Tremor de câmera" checked={shakeEnabled && !reducedMotion} onChange={() => setShakeEnabled(!shakeEnabled)} />
        <Toggle label="Câmera lenta no nocaute" checked={cinematicEnabled && !reducedMotion} onChange={() => setCinematicEnabled(!cinematicEnabled)} />
        <Toggle label="Brilho cinematográfico" checked={bloomEnabled && quality === 'balanced'} onChange={() => setBloomEnabled(!bloomEnabled)} />
        {reducedMotion && <small className="settings-note">O sistema pede movimento reduzido: o tremor e a câmera lenta ficam desligados. Para vê-los, ligue os efeitos de animação do sistema.</small>}
        {bloomEnabled && quality === 'light' && <small className="settings-note">O brilho só funciona na qualidade Equilibrada.</small>}
      </section>

      <section className="settings-group" aria-labelledby="settings-graphics">
        <h3 id="settings-graphics">Gráficos</h3>
        <label className="settings-field" htmlFor="settings-quality"><span>Qualidade 3D</span>
          <span className="combat-quality-select"><select id="settings-quality" value={quality} onChange={(event) => setQuality(event.target.value as RobotQuality)}><option value="balanced">Equilibrada</option><option value="light">Leve</option></select><ChevronDown size={13} aria-hidden="true" /></span></label>
        <p className="settings-fps">FPS da arena <strong>{sceneFps === null ? '—' : Math.round(sceneFps)}</strong></p>
        <small className="settings-note">Se a arena travar, use a qualidade Leve e deixe o brilho desligado.</small>
      </section>

      <section className="settings-group" aria-labelledby="settings-camera">
        <h3 id="settings-camera">Webcam</h3>
        <Toggle label="Exibir esqueleto" checked={showSkeleton} onChange={toggleSkeleton} />
        <Toggle label="Espelhar vídeo" checked={mirrored} onChange={toggleMirror} />
        <label className="settings-field" htmlFor="settings-resolution"><span>Resolução</span>
          <span className="combat-quality-select"><select id="settings-resolution" value={resolution} disabled={cameraBusy} onChange={(event) => setResolution(event.target.value as Resolution)}><option value="720p">1280 × 720 · HD</option><option value="480p">640 × 480 · Leve</option></select><ChevronDown size={13} aria-hidden="true" /></span></label>
        {cameraBusy && <small className="settings-note">Desligue a câmera para trocar a resolução.</small>}
      </section>

      <section className="settings-group" aria-labelledby="settings-keys">
        <h3 id="settings-keys"><Keyboard size={14} aria-hidden="true" />Atalhos</h3>
        <dl className="settings-keys">
          <div><dt><kbd>P</kbd></dt><dd>Pausar ou retomar a luta</dd></div>
          <div><dt><kbd>M</kbd></dt><dd>Ligar ou desligar o som</dd></div>
          <div><dt><kbd>F</kbd></dt><dd>Tela cheia durante a luta</dd></div>
          <div><dt><kbd>Esc</kbd></dt><dd>Fechar esta janela ou sair da tela cheia</dd></div>
        </dl>
      </section>
    </div>
  </dialog>
}

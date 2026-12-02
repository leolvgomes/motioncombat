import { Check, RotateCcw, X } from 'lucide-react'
import { useCombatMotionStore } from '../../stores/combat-motion-store'
import { useLabStore } from '../../stores/lab-store'
import { combatMotionRuntime } from './combat-motion-runtime'

/** The two things a webcam fight needs: the camera on and the body calibrated. */
export function ReadyCheck() {
  const calibration = useCombatMotionStore((state) => state.snapshot.calibration)
  const running = useLabStore((state) => state.session.status === 'running')
  const calibrated = calibration.stage === 'complete'
  const calibrating = calibration.stage === 'neutral' || calibration.stage === 'guard'
  const message = !running ? 'Ligue a webcam e fique de frente, da cintura para cima.'
    : calibrated ? 'Calibração pronta. Você pode lutar.'
      : calibration.message
  return <div className="ready-check">
    <ol className="ready-check-steps">
      <li className={running ? 'is-done' : 'is-current'}><span>{running ? <Check size={12} aria-hidden="true" /> : '1'}</span>Webcam ligada</li>
      <li className={calibrated ? 'is-done' : running ? 'is-current' : ''}><span>{calibrated ? <Check size={12} aria-hidden="true" /> : '2'}</span>Movimentos calibrados</li>
    </ol>
    {calibrating && <div className="calibration-progress" role="progressbar" aria-label="Progresso da calibração" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(calibration.progress * 100)}><span style={{ transform: `scaleX(${Math.max(0, Math.min(1, calibration.progress))})` }} /></div>}
    <p className="ready-check-message" role="status">{message}</p>
    {running && <div className="ready-check-actions">
      {calibrating
        ? <button type="button" className="combat-secondary-action is-subtle" onClick={() => combatMotionRuntime.cancelCalibration()}><X size={14} aria-hidden="true" />Cancelar</button>
        : <button type="button" className={calibrated ? 'combat-secondary-action' : 'combat-primary-action'} onClick={() => combatMotionRuntime.startCalibration()}><RotateCcw size={14} aria-hidden="true" />{calibrated ? 'Recalibrar' : 'Calibrar movimentos'}</button>}
    </div>}
  </div>
}

import type { CombatSnapshot } from '../../types/combat'
import { useMatchStore } from '../../stores/match-store'
import { useReplayStore } from '../../stores/replay-store'

/**
 * A fight owns the whole window from the moment it is armed until the player returns to the setup
 * screen, including demonstrations, results and replays.
 */
export function isInMatch(armed: boolean, phase: CombatSnapshot['phase'], replaying: boolean): boolean {
  return armed || phase !== 'ready' || replaying
}

export function useInMatch(): boolean {
  const armed = useMatchStore((state) => state.armed)
  const phase = useMatchStore((state) => state.snapshot.phase)
  const replaying = useReplayStore((state) => state.playback !== null)
  return isInMatch(armed, phase, replaying)
}

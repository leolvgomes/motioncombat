import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLabStore } from '../../stores/lab-store'
import { useCareerStore } from '../../stores/career-store'
import { DEFAULT_PROFILE, useProfileStore } from '../../stores/profile-store'
import { useReplayStore } from '../../stores/replay-store'
import { useMatchStore } from '../../stores/match-store'
import { useRobotStore } from '../../stores/robot-store'
import { useProgressStore } from '../../stores/progress-store'
import { CIRCUIT, EMPTY_CIRCUIT } from '../../engine/career/circuit'
import type { ProcessedPose } from '../../types/motion'
import { combatMotionRuntime } from '../motion-tracking/combat-motion-runtime'
import { publishPose } from '../motion-tracking/pose-stream'
import { publishAnimationGesture, resetAnimationSignals } from '../robot/animation-signals'
import { AUTO_RESUME_MS, MatchRuntime } from './match-runtime'

let now = 1000
let runtime: MatchRuntime

/** Only test inputs: application capture never reads this fixture. */
function capturedPose(): ProcessedPose {
  const landmarks = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.95 }))
  landmarks[0] = { x: 0.5, y: 0.15, z: 0, visibility: 0.95 }
  landmarks[11] = { x: 0.65, y: 0.4, z: 0, visibility: 0.95 }
  landmarks[12] = { x: 0.35, y: 0.4, z: 0, visibility: 0.95 }
  landmarks[13] = { x: 0.7, y: 0.6, z: 0, visibility: 0.95 }
  landmarks[14] = { x: 0.3, y: 0.6, z: 0, visibility: 0.95 }
  landmarks[15] = { x: 0.6, y: 0.25, z: 0, visibility: 0.95 }
  landmarks[16] = { x: 0.4, y: 0.25, z: 0, visibility: 0.95 }
  return { timestamp: now, landmarks, worldLandmarks: [], confidence: 0.95,
    visibleCount: 9, upperBodyVisibleCount: 9, status: 'tracking', framing: 'ready', shoulderWidth: 0.3, torsoLean: 0 }
}

function advance(seconds: number, capture = true) {
  for (let elapsed = 0; elapsed < seconds - 1e-8;) {
    const dt = Math.min(1 / 60, seconds - elapsed)
    elapsed += dt
    now += dt * 1000
    if (capture) publishPose(capturedPose())
    runtime.step(dt)
  }
}

beforeEach(() => {
  now = 1000
  resetAnimationSignals()
  combatMotionRuntime.reset()
  useLabStore.setState({ session: { status: 'running', delegate: 'CPU', error: null }, mirrored: false })
  useMatchStore.setState({ sceneFps: 60 })
  useRobotStore.setState({ mode: 'tracking' })
  vi.spyOn(combatMotionRuntime, 'calibrated', 'get').mockReturnValue(true)
  vi.spyOn(combatMotionRuntime, 'motionValid', 'get').mockReturnValue(true)
  publishPose(capturedPose())
  useCareerStore.setState({ records: [], persistent: true })
  useReplayStore.setState({ replays: [], persistent: true, playback: null })
  useProfileStore.setState({ ...DEFAULT_PROFILE })
  runtime = new MatchRuntime(() => now, () => 1_700_000_000_000 + now)
  runtime.step(0)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  publishPose(null)
  resetAnimationSignals()
  combatMotionRuntime.reset()
  useLabStore.setState({ session: { status: 'idle', delegate: null, error: null } })
  useRobotStore.setState({ mode: 'tracking' })
  runtime.reset()
})

/** Plays a whole match without capture input. */
function finishMatch(seconds = 170) {
  for (let elapsed = 0; elapsed < seconds && runtime.snapshot.phase !== 'finished'; elapsed += 1) advance(1, runtime.snapshot.mode === 'webcam')
  expect(runtime.snapshot.phase).toBe('finished')
}

describe('career and replay bridge', () => {
  it('records a finished webcam match once, with the current identity, and saves its replay', () => {
    useProfileStore.setState({ name: 'trovão', arena: 'stadium' })
    expect(runtime.start('webcam')).toBe(true)
    finishMatch()
    const { records } = useCareerStore.getState()
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({ id: runtime.currentMatchId, name: 'TROVÃO', arena: 'stadium', winner: runtime.snapshot.winner })
    advance(3)
    expect(useCareerStore.getState().records).toHaveLength(1)
    const { replays } = useReplayStore.getState()
    expect(replays).toHaveLength(1)
    expect(replays[0]!.meta).toMatchObject({ id: runtime.currentMatchId, mode: 'webcam', name: 'TROVÃO', arena: 'stadium' })
  })

  it('keeps demonstrations out of the career but available as replays', () => {
    runtime.start('demo')
    finishMatch()
    runtime.reset()
    expect(useCareerStore.getState().records).toEqual([])
    expect(useReplayStore.getState().replays.map(({ meta }) => meta.mode)).toEqual(['demo'])
  })

  it('leaves nothing behind for an abandoned match', () => {
    runtime.start('demo')
    advance(10, false)
    runtime.reset()
    expect(useReplayStore.getState().replays).toEqual([])
    expect(useCareerStore.getState().records).toEqual([])
  })

  it('plays a replay without touching the simulation, records or the live result', () => {
    runtime.start('demo')
    finishMatch()
    advance(3, false)
    const result = structuredClone(runtime.snapshot)
    const replay = useReplayStore.getState().replays[0]!
    const epoch = runtime.sceneEpoch
    expect(runtime.startReplay(replay)).toBe(true)
    expect(runtime.sceneEpoch).toBeGreaterThan(epoch)
    expect(runtime.replaying).toBe(true)
    expect(useReplayStore.getState().playback).toMatchObject({ time: 0, playing: true, speed: 1 })
    expect(runtime.start('demo')).toBe(false)
    const received: string[] = []
    const unsubscribe = runtime.subscribe((event) => received.push(event.type))
    runtime.setReplaySpeed(2)
    advance(replay.duration / 2 + 1, false)
    unsubscribe()
    expect(received).toEqual(replay.events.map(({ event }) => event.type))
    expect(useReplayStore.getState().playback).toMatchObject({ playing: false })
    expect(useReplayStore.getState().replays).toHaveLength(1)
    expect(useMatchStore.getState().opponentCue).toBeNull()
    runtime.toggleReplay()
    expect(useReplayStore.getState().playback).toMatchObject({ playing: true, time: 0 })
    runtime.seekReplay(5)
    expect(useReplayStore.getState().playback?.time).toBe(5)
    runtime.suspend('view')
    expect(useReplayStore.getState().playback?.playing).toBe(false)
    runtime.stopReplay()
    expect(useReplayStore.getState().playback).toBeNull()
    expect(runtime.snapshot).toEqual(result)
    expect(runtime.start('demo')).toBe(true)
  })

  it('never interrupts a running or paused match with a replay', () => {
    runtime.start('demo')
    finishMatch()
    runtime.reset()
    const replay = useReplayStore.getState().replays[0]!
    runtime.start('demo')
    advance(5, false)
    expect(runtime.startReplay(replay)).toBe(false)
    runtime.pause()
    expect(runtime.startReplay(replay)).toBe(false)
    expect(runtime.replaying).toBe(false)
    expect(runtime.snapshot.pauseReason).toBe('manual')
  })
})

describe('capture and match bridge', () => {
  it('unlocks a real-source match only after the actual calibrator and extractor accept both postures', () => {
    vi.restoreAllMocks()
    expect(runtime.start('webcam')).toBe(false)
    combatMotionRuntime.startCalibration()
    for (let index = 0; index <= 30; index++) {
      now = 1000 + index * 50
      const base = capturedPose()
      const sample = { ...base, landmarks: base.landmarks.map((point, landmark) =>
        landmark === 15 ? { ...point, x: 0.72, y: 0.84 }
          : landmark === 16 ? { ...point, x: 0.28, y: 0.84 } : point) }
      publishPose(sample)
      combatMotionRuntime.process(sample)
      runtime.step(0.05)
    }
    expect(combatMotionRuntime.calibrated).toBe(false)
    for (let index = 0; index <= 25; index++) {
      now = 2550 + index * 50
      const sample = capturedPose()
      publishPose(sample)
      combatMotionRuntime.process(sample)
      runtime.step(0.05)
    }
    expect(combatMotionRuntime.calibrated).toBe(true)
    expect(combatMotionRuntime.motionValid).toBe(true)
    expect(useMatchStore.getState().canFight).toBe(true)
    expect(runtime.start('webcam')).toBe(true)
  })

  it('rejects live starts without calibration, without changing the camera source', () => {
    vi.spyOn(combatMotionRuntime, 'calibrated', 'get').mockReturnValue(false)
    expect(runtime.start('webcam')).toBe(false)
    expect(runtime.snapshot.phase).toBe('ready')
    expect(useRobotStore.getState().mode).toBe('tracking')
    expect(useMatchStore.getState().canFight).toBe(false)
  })

  it.each(['stopped', 'stale', 'invalid'] as const)('rejects a %s capture even with a calibration profile', (reason) => {
    if (reason === 'stopped') useLabStore.setState({ session: { status: 'idle', delegate: null, error: null } })
    if (reason === 'stale') now += 401
    if (reason === 'invalid') vi.spyOn(combatMotionRuntime, 'motionValid', 'get').mockReturnValue(false)
    expect(runtime.start('webcam')).toBe(false)
  })

  it('consumes pre-match and countdown pulses, then accepts one new real-source attack', () => {
    publishAnimationGesture({ type: 'PUNCH_LEFT', confidence: 0.95, timestamp: now })
    expect(runtime.start('webcam')).toBe(true)
    advance(1)
    publishAnimationGesture({ type: 'PUNCH_RIGHT', confidence: 0.95, timestamp: now })
    advance(2.2)
    expect(runtime.snapshot.phase).toBe('fighting')
    expect(runtime.snapshot.playerStats.attacks).toBe(0)
    publishAnimationGesture({ type: 'PUNCH_LEFT', confidence: 0.95, timestamp: now })
    advance(0.1)
    expect(runtime.snapshot.playerStats.attacks).toBe(1)
    advance(0.8)
    expect(runtime.snapshot.playerStats.attacks).toBe(1)
  })

  it('pauses on signal loss and discards paused attacks before an explicit resume', () => {
    runtime.start('webcam')
    advance(3.2)
    const time = runtime.snapshot.secondsLeft
    publishPose(null)
    advance(1, false)
    expect(runtime.snapshot.pauseReason).toBe('tracking')
    expect(runtime.snapshot.secondsLeft).toBe(time)
    publishAnimationGesture({ type: 'PUNCH_LEFT', confidence: 0.95, timestamp: now })
    publishPose(capturedPose())
    runtime.step(0)
    expect(runtime.snapshot.pauseReason).toBe('tracking')
    expect(runtime.resume()).toBe(true)
    advance(0.3)
    expect(runtime.snapshot.playerStats.attacks).toBe(0)
  })

  it('resumes by itself once the returning player holds the guard', () => {
    const posture = vi.spyOn(combatMotionRuntime, 'currentPosture', 'get').mockReturnValue('neutral')
    runtime.start('webcam')
    advance(3.2)
    const time = runtime.snapshot.secondsLeft
    publishPose(null)
    advance(1, false)
    expect(runtime.snapshot.pauseReason).toBe('tracking')
    // Back in view, arms down: the match keeps waiting.
    advance(3)
    expect(runtime.snapshot.pauseReason).toBe('tracking')
    posture.mockReturnValue('guard')
    advance((AUTO_RESUME_MS - 200) / 1000)
    expect(runtime.snapshot.pauseReason).toBe('tracking')
    expect(useMatchStore.getState().autoResume).toBeGreaterThan(0)
    // Dropping the guard restarts the hold.
    posture.mockReturnValue('neutral')
    advance(0.1)
    posture.mockReturnValue('guard')
    advance((AUTO_RESUME_MS - 200) / 1000)
    expect(runtime.snapshot.pauseReason).toBe('tracking')
    advance(0.3)
    expect(runtime.snapshot.pauseReason).toBeNull()
    expect(useMatchStore.getState().autoResume).toBeNull()
    // Only the frames after the resume inside the last step have run.
    expect(time - runtime.snapshot.secondsLeft).toBeLessThan(0.2)
    advance(0.5)
    expect(runtime.snapshot.secondsLeft).toBeLessThan(time - 0.4)
  })

  it('arms a start that waits for the player to take position in guard', () => {
    const posture = vi.spyOn(combatMotionRuntime, 'currentPosture', 'get').mockReturnValue('neutral')
    // At the computer: too close to be framed, but the camera is running and calibrated.
    publishPose(null)
    expect(runtime.arm()).toBe(true)
    expect(useMatchStore.getState().armed).toBe(true)
    advance(5, false)
    expect(runtime.snapshot.phase).toBe('ready')
    advance(3)
    expect(runtime.snapshot.phase).toBe('ready')
    posture.mockReturnValue('guard')
    advance((AUTO_RESUME_MS - 200) / 1000)
    expect(runtime.snapshot.phase).toBe('ready')
    expect(useMatchStore.getState().autoResume).toBeGreaterThan(0)
    advance(0.3)
    expect(runtime.snapshot.phase).toBe('countdown')
    expect(runtime.snapshot.mode).toBe('webcam')
    expect(useMatchStore.getState()).toMatchObject({ armed: false, autoResume: null })
  })

  it('cancels an armed start and refuses to arm without calibration', () => {
    vi.spyOn(combatMotionRuntime, 'currentPosture', 'get').mockReturnValue('guard')
    expect(runtime.arm()).toBe(true)
    runtime.disarm()
    advance(3)
    expect(runtime.snapshot.phase).toBe('ready')
    vi.spyOn(combatMotionRuntime, 'calibrated', 'get').mockReturnValue(false)
    expect(runtime.arm()).toBe(false)
    expect(useMatchStore.getState()).toMatchObject({ armed: false, canArm: false })
  })

  it('never releases a manual pause or a match without a visible arena by guard', () => {
    vi.spyOn(combatMotionRuntime, 'currentPosture', 'get').mockReturnValue('guard')
    runtime.start('webcam')
    advance(3.2)
    runtime.pause()
    advance(3)
    expect(runtime.snapshot.pauseReason).toBe('manual')
    expect(runtime.resume()).toBe(true)
    useMatchStore.setState({ sceneFps: null })
    publishPose(null)
    advance(1, false)
    advance(3)
    expect(runtime.snapshot.pauseReason).toBe('tracking')
  })

  it('does not interrupt the camera when a second start command is rejected', () => {
    expect(runtime.start('webcam')).toBe(true)
    expect(runtime.start('demo')).toBe(false)
    expect(runtime.snapshot.mode).toBe('webcam')
    expect(useRobotStore.getState().mode).toBe('tracking')
  })

  it('publishes a visible opponent preparation cue before its attack', () => {
    runtime.start('demo')
    let sawCue = false
    let endedCue = false
    for (let index = 0; index < 1000; index++) {
      advance(1 / 60, false)
      const cue = useMatchStore.getState().opponentCue
      if (cue) {
        sawCue = true
        expect(runtime.fighters.opponent.action).toBe('telegraph')
      } else if (sawCue) { endedCue = true; break }
    }
    expect(sawCue).toBe(true)
    expect(endedCue).toBe(true)
  })

  it('requires explicit resume after leaving the arena and preserves the match', () => {
    runtime.start('demo')
    advance(4, false)
    runtime.suspend('view')
    const time = runtime.snapshot.secondsLeft
    advance(1, false)
    expect(runtime.snapshot.pauseReason).toBe('view')
    expect(runtime.snapshot.secondsLeft).toBe(time)
    expect(runtime.resume()).toBe(true)
    advance(0.2, false)
    expect(runtime.snapshot.secondsLeft).toBeLessThan(time)
  })

  it('isolates programmed demo input from capture and gesture pulses', () => {
    vi.spyOn(combatMotionRuntime, 'calibrated', 'get').mockReturnValue(false)
    expect(runtime.start('demo')).toBe(true)
    expect(useRobotStore.getState().mode).toBe('demo')
    expect(useMatchStore.getState().canFight).toBe(false)
    publishAnimationGesture({ type: 'PUNCH_LEFT', confidence: 0.95, timestamp: now })
    advance(0.2, false)
    expect(runtime.snapshot.playerStats.attacks).toBe(0)
    advance(20, false)
    expect(runtime.snapshot.playerStats.attacks).toBeGreaterThan(0)
    expect(runtime.snapshot.mode).toBe('demo')
  })

  it('pauses hidden pages immediately instead of advancing a background match', () => {
    runtime.start('demo')
    advance(3.2, false)
    const time = runtime.snapshot.secondsLeft
    vi.stubGlobal('document', { hidden: true })
    advance(0.2, false)
    expect(runtime.snapshot.pauseReason).toBe('hidden')
    expect(runtime.snapshot.secondsLeft).toBe(time)
  })

  it('publishes independent UI snapshots rather than mutable simulation objects', () => {
    runtime.start('webcam')
    advance(3.2)
    const prior = useMatchStore.getState().snapshot
    expect(prior.playerStats.attacks).toBe(0)
    publishAnimationGesture({ type: 'PUNCH_LEFT', confidence: 0.95, timestamp: now })
    advance(0.2)
    expect(runtime.snapshot.playerStats.attacks).toBe(1)
    expect(prior.playerStats.attacks).toBe(0)
    expect(useMatchStore.getState().snapshot.playerStats.attacks).toBe(1)
  })

  it('delivers presentation events once, in order, and isolates failing listeners', () => {
    const received: string[] = []
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const failing = runtime.subscribe(() => { throw new Error('effect failure') })
    const unsubscribe = runtime.subscribe((event) => received.push(event.type === 'countdown' ? `countdown:${event.value}` : event.type))
    runtime.start('demo')
    expect(received).toEqual(['countdown:3'])
    advance(3.1, false)
    expect(received).toEqual(['countdown:3', 'countdown:2', 'countdown:1', 'fight'])
    expect(runtime.snapshot.phase).toBe('fighting')
    failing()
    unsubscribe()
    advance(10, false)
    expect(received).toHaveLength(4)
    expect(console.error).toHaveBeenCalled()
  })

  it('emits no events for a rejected webcam start', () => {
    const received: unknown[] = []
    const unsubscribe = runtime.subscribe((event) => received.push(event))
    useLabStore.setState({ session: { status: 'idle', delegate: null, error: null } })
    expect(runtime.start('webcam')).toBe(false)
    advance(1, false)
    expect(received).toEqual([])
    unsubscribe()
  })
})

describe('single-player content', () => {
  beforeEach(() => {
    useProgressStore.setState({ circuit: EMPTY_CIRCUIT, tutorialCompleted: false, persistent: true })
  })

  it('makes every demonstration a different fight', () => {
    const fights = new Set<string>()
    for (let index = 0; index < 4; index++) {
      runtime.start('demo')
      advance(12, false)
      fights.add(`${useMatchStore.getState().rival}:${runtime.snapshot.playerHealth}:${runtime.snapshot.opponentHealth}`)
      runtime.reset()
    }
    expect(fights.size).toBeGreaterThan(1)
  })

  it('fights the chosen opponent and difficulty and records both', () => {
    useProfileStore.setState({ opponent: 'magna', difficulty: 'hard' })
    runtime.select('quick')
    expect(useMatchStore.getState()).toMatchObject({ rival: 'magna', difficulty: 'hard' })
    expect(runtime.start('webcam')).toBe(true)
    finishMatch()
    expect(useCareerStore.getState().records[0]).toMatchObject({ rival: 'magna', difficulty: 'hard' })
    advance(3)
    expect(useReplayStore.getState().replays[0]!.meta).toMatchObject({ opponent: 'magna', difficulty: 'hard' })
  })

  it('starts the circuit with its first opponent and applies the result to the run', () => {
    useProfileStore.setState({ difficulty: 'easy' })
    runtime.select('circuit')
    expect(useMatchStore.getState()).toMatchObject({ kind: 'circuit', rival: CIRCUIT[0] })
    expect(runtime.start('webcam')).toBe(true)
    expect(useProgressStore.getState().circuit.run).toMatchObject({ stage: 0, difficulty: 'easy' })
    finishMatch()
    const outcome = useMatchStore.getState().circuitOutcome
    const winner = runtime.snapshot.winner
    expect(outcome).toBe(winner === 'player' ? 'advanced' : winner === 'draw' ? 'retry' : 'eliminated')
    expect(useCareerStore.getState().records[0]).toMatchObject({ rival: CIRCUIT[0], difficulty: 'easy' })
  })

  it('runs the guided training without a clock, career entry or replay', () => {
    vi.spyOn(combatMotionRuntime, 'currentPosture', 'get').mockReturnValue('guard')
    runtime.select('training')
    expect(useMatchStore.getState().rival).toBe('sparring')
    expect(runtime.start('webcam')).toBe(true)
    advance(6)
    const { training } = useMatchStore.getState()
    expect(training?.step.id).toBe('straights')
    expect(runtime.snapshot.secondsLeft).toBe(45)
    runtime.skipTrainingStep()
    expect(useMatchStore.getState().training?.index).toBe(2)
    for (let index = 0; index < 8; index++) runtime.skipTrainingStep()
    expect(useMatchStore.getState().training?.finished).toBe(true)
    expect(useProgressStore.getState().tutorialCompleted).toBe(true)
    runtime.reset()
    expect(useMatchStore.getState().training).toBeNull()
    expect(useCareerStore.getState().records).toEqual([])
    expect(useReplayStore.getState().replays).toEqual([])
  })

  it('makes the training robot swing during the defence drills', () => {
    vi.spyOn(combatMotionRuntime, 'currentPosture', 'get').mockReturnValue('guard')
    useProfileStore.setState({ advancedAttacks: false })
    runtime.select('training')
    runtime.start('webcam')
    advance(6)
    runtime.skipTrainingStep()
    expect(useMatchStore.getState().training?.step.id).toBe('block')
    const attacks: string[] = []
    const unsubscribe = runtime.subscribe((event) => { if (event.type === 'impact') attacks.push(`${event.impact.attacker}:${event.impact.result}`) })
    advance(8)
    unsubscribe()
    expect(attacks).toContain('opponent:blocked')
    expect(useMatchStore.getState().training?.step.id).toBe('dodge')
  })

  it('does not change the selection while a match runs', () => {
    runtime.start('demo')
    runtime.select('training')
    expect(useMatchStore.getState().kind).toBe('quick')
  })
})

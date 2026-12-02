import { Component, memo, useEffect, useMemo, useRef, useState } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Color, Matrix4, Vector2, Vector3 } from 'three'
import type { InstancedMesh, Mesh, MeshBasicMaterial, PerspectiveCamera, PointLight } from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { COMBAT_RULES } from '../../engine/combat/config'
import { KnockoutCinematic, SmokePuffs, SpecialFlash, damageLevel, fallAmount, lightFlicker, smokeRate } from '../../engine/effects/cinematic-effects'
import { CameraShake, ImpactParticles, ImpactPulses, impactFeedback } from '../../engine/effects/impact-effects'
import { RIG_JOINTS } from '../../engine/motion/rig-controller'
import { useMatchStore } from '../../stores/match-store'
import { useProfileStore } from '../../stores/profile-store'
import { useReplayStore } from '../../stores/replay-store'
import { useRobotStore } from '../../stores/robot-store'
import { useSettingsStore } from '../../stores/settings-store'
import type { FighterFrame, FighterId } from '../../types/combat'
import type { ArenaId } from '../../types/customization'
import { matchRuntime } from '../combat/match-runtime'
import { RIVAL_APPEARANCES } from '../customization/catalog'
import { FrameLimiter } from '../robot/FrameLimiter'
import { RobotModel } from '../robot/RobotModel'
import type { RobotRig } from '../robot/RobotModel'
import { createArenaResources, PULSE_CAPACITY, TEAM_COLOR } from './arena-resources'
import type { ArenaResources } from './arena-resources'
import { BACKDROPS, FLOOR_Y, Ring } from './ArenaScenery'
import { CHASE_CAMERA_FOV, CHASE_HEAD_Y, chasePivot, getChaseCamera, getKnockoutCamera } from './arena-camera'
import { createGradePass } from './grade-pass'

const IMPACT_COLOR = new Color('#fff0c5')
const FIGHTER_IDS = ['player', 'opponent'] as const
const SPARK_CAPACITY = 64
const SMOKE_CAPACITY = 48
/** A knocked-out robot ends almost flat on its back. */
const FALL_ANGLE = 1.42
const SMOKE_DARK = new Color('#1c1f22')
const SMOKE_LIGHT = new Color('#6b7075')
const SPARK_COLORS = {
  hit: [new Color('#ff5a1f'), new Color('#ffe2a0')],
  blocked: [new Color('#2a8fc4'), new Color('#bff7ff')],
} as const

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

/** Presentation-only state for one canvas. It reads combat events but never feeds back into the simulation. */
function createArenaFeedback() {
  const particles = new ImpactParticles(SPARK_CAPACITY)
  const pulses = new ImpactPulses(PULSE_CAPACITY)
  const shake = new CameraShake()
  const smoke = new SmokePuffs(SMOKE_CAPACITY)
  const knockout = new KnockoutCinematic()
  const flash = new SpecialFlash()
  const flashPoint = new Vector3()
  /** World position of the player's head, where the third-person camera hangs from. */
  const playerHead = new Vector3(0, CHASE_HEAD_Y, COMBAT_RULES.playerStartZ)
  return {
    particles, pulses, shake, smoke, knockout, flash, flashPoint, playerHead,
    /** Clock multiplier for this frame; below 1 during the knockout slow motion. */
    timeScale: 1,
    reducedMotion: false,
    clear() { particles.clear(); pulses.clear(); shake.clear(); smoke.clear(); knockout.clear(); flash.clear(); this.timeScale = 1 },
  }
}

type ArenaFeedback = ReturnType<typeof createArenaFeedback>

function useArenaDisposal(resources: ArenaResources) {
  const pending = useRef(new Map<ArenaResources, ReturnType<typeof setTimeout>>())
  useEffect(() => {
    const disposals = pending.current
    const timer = disposals.get(resources)
    if (timer !== undefined) { clearTimeout(timer); disposals.delete(resources) }
    return () => {
      disposals.set(resources, setTimeout(() => { resources.dispose(); disposals.delete(resources) }, 0))
    }
  }, [resources])
}

function applyFighter(model: RobotRig, frame: FighterFrame, marker: Mesh, material: MeshBasicMaterial, id: FighterId, swing: number, reduced: boolean, fall: number) {
  model.root.position.fromArray(frame.position)
  // Euler XYZ applies X last, about the world axis: each robot falls backward, away from its opponent.
  model.root.rotation.set((id === 'player' ? -1 : 1) * fall * FALL_ANGLE, frame.yaw, 0)
  for (const name of RIG_JOINTS) model[name].quaternion.copy(frame.rotations[name])
  model.leftHip.rotation.set(-0.025 + swing, 0, 0.025)
  model.rightHip.rotation.set(0.025 - swing, 0, -0.025)
  model.leftKnee.rotation.set(0.055 + Math.max(0, -swing) * 0.7, 0, 0)
  model.rightKnee.rotation.set(0.055 + Math.max(0, swing) * 0.7, 0, 0)
  marker.position.set(frame.position[0], 0.006, frame.position[2])
  const flash = Number.isFinite(frame.hitFlash) ? Math.max(0, Math.min(1, frame.hitFlash)) : 0
  material.color.copy(TEAM_COLOR[id]).lerp(IMPACT_COLOR, flash)
  material.opacity = 0.25 + flash * 0.65
  marker.scale.setScalar(reduced ? 1 : 1 + flash * 0.12)
}

const emitPoint = new Vector3()

function ArenaFighters({ resources, feedback }: { resources: ArenaResources; feedback: ArenaFeedback }) {
  const look = useProfileStore((state) => state.look)
  const replayLook = useReplayStore((state) => state.playback?.meta.look)
  const rival = useMatchStore((state) => state.rival)
  const player = useRef<RobotRig | null>(null)
  const opponent = useRef<RobotRig | null>(null)
  const playerMarker = useRef<Mesh>(null)
  const opponentMarker = useRef<Mesh>(null)
  const reducedMotion = useRef(false)
  const timer = useRef({ elapsed: 0, frames: 0, primed: false })
  const legs = useRef({ player: { phase: 0, swing: 0 }, opponent: { phase: Math.PI, swing: 0 } })
  const wear = useRef({
    player: { knockedOut: 0, glow: 0, crackle: 0 }, opponent: { knockedOut: 0, glow: 0, crackle: 0 }, clock: 0,
  })
  const rigs = { player, opponent }
  const markers = { player: playerMarker, opponent: opponentMarker }

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => { reducedMotion.current = preference.matches; feedback.reducedMotion = preference.matches }
    const resetTiming = () => { timer.current = { elapsed: 0, frames: 0, primed: false } }
    update()
    preference.addEventListener('change', update)
    document.addEventListener('visibilitychange', resetTiming)
    return () => {
      preference.removeEventListener('change', update)
      document.removeEventListener('visibilitychange', resetTiming)
    }
  }, [feedback])

  useFrame((_state, elapsed) => {
    if (!player.current || !opponent.current || !playerMarker.current || !opponentMarker.current || document.visibilityState === 'hidden') return
    const real = Math.max(0, Math.min(Number.isFinite(elapsed) ? elapsed : 0, 0.1))
    const settings = useSettingsStore.getState()
    feedback.knockout.step(real)
    // The slowed clock drives the match too, but only once the round is decided, so it never changes a result.
    feedback.timeScale = settings.cinematicEnabled && !reducedMotion.current ? feedback.knockout.timeScale : 1
    const dt = real * feedback.timeScale
    matchRuntime.step(dt)
    const frames = matchRuntime.fighters
    const snapshot = matchRuntime.snapshot
    const advancing = snapshot.phase === 'fighting' && snapshot.pauseReason === null
    const decided = snapshot.phase === 'round-over' || snapshot.phase === 'finished'
    const frozen = snapshot.pauseReason !== null
    if (!frozen) wear.current.clock += dt
    for (const id of FIGHTER_IDS) {
      const model = rigs[id].current
      const marker = markers[id].current
      if (!model || !marker) continue
      const frame = frames[id]
      const leg = legs.current[id]
      if (reducedMotion.current) leg.swing = 0
      else if (advancing) {
        const moving = frame.action === 'approaching' || frame.action === 'retreating'
        if (moving) leg.phase += dt * 8
        const target = moving ? Math.sin(leg.phase) * 0.1 : 0
        leg.swing += (target - leg.swing) * -Math.expm1(-dt * 12)
      }
      const health = id === 'player' ? snapshot.playerHealth : snapshot.opponentHealth
      const state = wear.current[id]
      state.knockedOut = decided && health <= 0 ? state.knockedOut + (frozen ? 0 : dt) : 0
      const fall = state.knockedOut > 0 ? reducedMotion.current ? 1 : fallAmount(state.knockedOut) : 0
      applyFighter(model, frame, marker, resources.materials[id === 'player' ? 'playerMarker' : 'opponentMarker'], id, leg.swing, reducedMotion.current, fall)
      if (id === 'player') model.head.getWorldPosition(feedback.playerHead)
      const level = damageLevel(health)
      // The special's glow rises fast while it is thrown and fades after it.
      const glowTarget = frame.special && frame.action === 'attacking' ? 1 : 0
      state.glow += (glowTarget - state.glow) * -Math.expm1(-real * (glowTarget > state.glow ? 18 : 5))
      model.condition(level, reducedMotion.current ? 1 : lightFlicker(level, wear.current.clock), state.glow)
      if (!settings.effectsEnabled || frozen || snapshot.phase === 'ready') continue
      model.head.getWorldPosition(emitPoint)
      feedback.smoke.emit(id, smokeRate(level), dt, emitPoint.x, emitPoint.y - 0.18, emitPoint.z)
      if (level >= 0.7 && health > 0) {
        state.crackle -= dt
        if (state.crackle <= 0) {
          state.crackle = 0.45 + (1 - level) * 2.4 + (Math.sin(wear.current.clock * 13.7 + (id === 'player' ? 0 : 2)) + 1) * 0.35
          model.leftShoulder.getWorldPosition(emitPoint)
          feedback.particles.burst('hit', emitPoint.x, emitPoint.y, emitPoint.z, id === 'player' ? -1 : 1, 0.22)
        }
      }
    }
    if (!timer.current.primed) { timer.current.primed = true; return }
    timer.current.elapsed += elapsed
    timer.current.frames += 1
    if (timer.current.elapsed >= 0.5) {
      matchRuntime.setSceneFps(timer.current.frames / timer.current.elapsed)
      timer.current.elapsed = 0
      timer.current.frames = 0
    }
  })

  return <>
    <RobotModel rigRef={player} look={replayLook ?? look} />
    <RobotModel rigRef={opponent} variant="opponent" appearance={RIVAL_APPEARANCES[rival]} />
    <mesh ref={playerMarker} geometry={resources.geometries.marker} material={resources.materials.playerMarker} rotation={[-Math.PI / 2, 0, 0]} />
    <mesh ref={opponentMarker} geometry={resources.geometries.marker} material={resources.materials.opponentMarker} rotation={[-Math.PI / 2, 0, 0]} />
  </>
}

const sparkMatrix = new Matrix4()
const sparkColor = new Color()

function ArenaEffects({ resources, feedback }: { resources: ArenaResources; feedback: ArenaFeedback }) {
  const sparks = useRef<InstancedMesh>(null)
  const smoke = useRef<InstancedMesh>(null)
  const flashLight = useRef<PointLight>(null)
  const pulses = useRef<(Mesh | null)[]>([])
  const epoch = useRef(matchRuntime.sceneEpoch)

  useEffect(() => {
    const mesh = sparks.current
    if (!mesh) return
    // Allocates the per-instance colour buffer once; only `count` instances are drawn.
    for (let index = 0; index < SPARK_CAPACITY; index++) mesh.setColorAt(index, sparkColor.set(0, 0, 0))
    mesh.count = 0
    const puffs = smoke.current
    if (!puffs) return
    for (let index = 0; index < SMOKE_CAPACITY; index++) puffs.setColorAt(index, sparkColor.set(0, 0, 0))
    puffs.count = 0
  }, [])

  useEffect(() => matchRuntime.subscribe((event) => {
    if (event.type !== 'impact') return
    const settings = useSettingsStore.getState()
    const reduced = prefersReducedMotion()
    const response = impactFeedback(event, matchRuntime.snapshot.mode)
    const [x, y, z] = event.position
    if (settings.effectsEnabled && response.burst) {
      feedback.particles.burst(response.burst, x, y, z, response.direction, response.amount * (reduced ? 0.5 : 1))
      feedback.pulses.spawn(response.burst, x, y, z)
      if (event.impact.special) { feedback.flash.trigger(); feedback.flashPoint.set(x, y, z) }
    }
    if (settings.shakeEnabled && !reduced) {
      feedback.shake.add(response.shake)
      // The camera rides behind the player: it lunges with a landed punch and recoils from one taken.
      feedback.shake.kick(response.direction * response.shake * (event.impact.attacker === 'player' ? 0.6 : 1))
    }
    const landed = event.impact.result === 'hit' || event.impact.result === 'blocked'
    if (landed && event.defenderHealth <= 0 && settings.cinematicEnabled && !reduced) {
      const [fx, , fz] = matchRuntime.fighters[event.impact.attacker === 'player' ? 'opponent' : 'player'].position
      feedback.knockout.trigger(fx, 0.9, fz)
    }
  }), [feedback])

  useFrame(({ camera }, elapsed) => {
    const snapshot = matchRuntime.snapshot
    if (snapshot.phase === 'ready' || epoch.current !== matchRuntime.sceneEpoch) feedback.clear()
    epoch.current = matchRuntime.sceneEpoch
    // Paused matches freeze their sparks with the rest of the scene.
    const dt = snapshot.pauseReason === null ? Math.max(0, Math.min(Number.isFinite(elapsed) ? elapsed : 0, 0.1)) * feedback.timeScale : 0
    const { particles } = feedback
    particles.step(dt)
    feedback.pulses.step(dt)
    feedback.smoke.step(dt)
    feedback.flash.step(dt)
    const light = flashLight.current
    if (light) {
      const strength = feedback.flash.strength
      light.visible = strength > 0
      light.intensity = strength * strength * 60
      light.position.copy(feedback.flashPoint)
    }
    const puffs = smoke.current
    if (puffs) {
      const { smoke: pool } = feedback
      for (let index = 0; index < pool.count; index++) {
        const age = pool.age(index)
        // Grows as it rises, thinning out (shrinking) at the end of its life.
        const size = 0.07 + age * 0.22 * (age > 0.75 ? (1 - age) / 0.25 : 1)
        sparkMatrix.makeScale(size, size, size)
        sparkMatrix.setPosition(pool.position[index * 3], pool.position[index * 3 + 1], pool.position[index * 3 + 2])
        puffs.setMatrixAt(index, sparkMatrix)
        puffs.setColorAt(index, sparkColor.copy(SMOKE_DARK).lerp(SMOKE_LIGHT, age))
      }
      puffs.count = pool.count
      puffs.instanceMatrix.needsUpdate = true
      if (puffs.instanceColor) puffs.instanceColor.needsUpdate = true
    }
    const mesh = sparks.current
    if (mesh) {
      for (let index = 0; index < particles.count; index++) {
        const fade = particles.fade(index)
        const size = (particles.kind[index] === 0 ? 0.034 : 0.026) * (0.35 + fade * 0.65)
        sparkMatrix.makeScale(size, size * 1.6, size)
        sparkMatrix.setPosition(particles.position[index * 3], particles.position[index * 3 + 1], particles.position[index * 3 + 2])
        mesh.setMatrixAt(index, sparkMatrix)
        const [end, start] = SPARK_COLORS[particles.kind[index] === 0 ? 'hit' : 'blocked']
        mesh.setColorAt(index, sparkColor.copy(end).lerp(start, fade))
      }
      mesh.count = particles.count
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    feedback.pulses.pulses.forEach((pulse, index) => {
      const ring = pulses.current[index]
      if (!ring) return
      ring.visible = pulse.active
      if (!pulse.active) return
      const progress = feedback.pulses.progress(pulse)
      const blocked = pulse.kind === 'blocked'
      ring.position.set(pulse.x, pulse.y, pulse.z)
      ring.quaternion.copy(camera.quaternion)
      ring.scale.setScalar(blocked ? 0.2 + progress * 0.36 : 0.08 + progress * 0.3)
      const material = resources.pulseMaterials[index]
      material.color.copy(blocked ? SPARK_COLORS.blocked[1] : SPARK_COLORS.hit[1])
      material.opacity = (1 - progress) * (blocked ? 0.8 : 0.95)
    })
  })

  return <>
    <instancedMesh ref={sparks} args={[resources.geometries.spark, resources.materials.spark, SPARK_CAPACITY]} frustumCulled={false} />
    <instancedMesh ref={smoke} args={[resources.geometries.smoke, resources.materials.smoke, SMOKE_CAPACITY]} frustumCulled={false} renderOrder={1} />
    <pointLight ref={flashLight} color="#bff7ff" distance={4} decay={2} intensity={0} visible={false} />
    {resources.pulseMaterials.map((material, index) => <mesh key={index} ref={(mesh) => { pulses.current[index] = mesh }}
      geometry={resources.geometries.pulse} material={material} visible={false} renderOrder={2} />)}
  </>
}

function ArenaWorld({ light }: { light: boolean }) {
  const feedback = useMemo(createArenaFeedback, [])
  const chosen = useProfileStore((state) => state.arena)
  const arena = useReplayStore((state) => state.playback?.meta.arena) ?? chosen
  const bloom = useSettingsStore((state) => state.bloomEnabled)
  return <>
    <ArenaScene key={arena} light={light} feedback={feedback} arena={arena} />
    <ArenaCamera feedback={feedback} />
    {bloom && !light && <ArenaCinematicLook feedback={feedback} />}
  </>
}

/**
 * Optional cinematic look: bloom on lamps, LEDs, sparks and the special's flash, then a grade with a
 * vignette, colour fringes on heavy blows and a drained, contrasty knockout. It takes over rendering
 * (priority 1), at the cost of extra full-screen passes, so it is never used in Light quality.
 */
function ArenaCinematicLook({ feedback }: { feedback: ArenaFeedback }) {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const camera = useThree((state) => state.camera)
  const width = useThree((state) => state.size.width)
  const height = useThree((state) => state.size.height)
  const { composer, bloom, grade } = useMemo(() => {
    const result = new EffectComposer(gl)
    const bloomPass = new UnrealBloomPass(new Vector2(256, 256), 0.45, 0.5, 1.15)
    const gradePass = createGradePass()
    result.addPass(new RenderPass(scene, camera))
    result.addPass(bloomPass)
    result.addPass(new OutputPass())
    result.addPass(gradePass)
    return { composer: result, bloom: bloomPass, grade: gradePass }
  }, [gl, scene, camera])
  useEffect(() => {
    composer.setPixelRatio(gl.getPixelRatio())
    composer.setSize(width, height)
    grade.uniforms.aspect.value = width / Math.max(1, height)
  }, [composer, grade, gl, width, height])
  useEffect(() => () => { grade.material.dispose(); composer.dispose() }, [composer, grade])
  useFrame((_state, delta) => {
    const knockout = feedback.knockout.closeUp
    const impact = feedback.reducedMotion ? 0 : feedback.shake.trauma
    bloom.strength = 0.45 + feedback.flash.strength * 1.1 + knockout * 0.4
    grade.uniforms.impact.value = impact * impact
    grade.uniforms.knockout.value = knockout
    composer.render(delta)
  }, 1)
  return null
}

function ArenaScene({ light, feedback, arena }: { light: boolean; feedback: ArenaFeedback; arena: ArenaId }) {
  const resources = useMemo(() => createArenaResources(arena), [arena])
  const Backdrop = BACKDROPS[arena]
  useArenaDisposal(resources)
  const { theme, geometries: g, materials: m } = resources
  return <>
    <color attach="background" args={[theme.sky]} />
    <fog attach="fog" args={[theme.sky, theme.fog[0], theme.fog[1]]} />
    <ambientLight intensity={theme.ambient} />
    <hemisphereLight args={theme.hemisphere} />
    <directionalLight position={[-2.5, 8, 1.5]} color={theme.key.color} intensity={theme.key.intensity} castShadow={!light} shadow-mapSize={[1024, 1024]} shadow-camera-left={-4} shadow-camera-right={4} shadow-camera-top={5.5} shadow-camera-bottom={-2} shadow-camera-near={0.1} shadow-camera-far={20} shadow-bias={-0.0005} />
    <directionalLight position={[3, 4, 6]} color={theme.rim.color} intensity={theme.rim.intensity} />
    <directionalLight position={[-1.5, 5, -6]} color={theme.fill.color} intensity={theme.fill.intensity} />
    <group dispose={null}>
      <mesh geometry={g.box} material={m.floor} position={[0, FLOOR_Y - 0.01, 0.6]} scale={[60, 0.02, 60]} />
      <Ring resources={resources} />
      <Backdrop resources={resources} />
      <ArenaFighters resources={resources} feedback={feedback} />
      <ArenaEffects resources={resources} feedback={feedback} />
    </group>
  </>
}

const focusTarget = new Vector3()
const lookTarget = new Vector3()
const orbitPosition = new Vector3()
const viewDirection = new Vector3()

/**
 * Third-person camera hung from the player's head: it moves, ducks and swings with the robot, rolls a
 * little with its lean, kicks with heavy blows and, on a knockout, swings low around the fallen robot.
 */
function ArenaCamera({ feedback }: { feedback: ArenaFeedback }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const width = useThree((state) => state.size.width)
  const height = useThree((state) => state.size.height)
  const follow = useRef({ pivot: new Vector3(), opponentX: 0, opponentZ: 0, roll: 0, knockoutFrom: new Vector3(), inKnockout: false, primed: false })
  const offset = useRef({ x: 0, y: 0, z: 0 })
  useFrame((_state, elapsed) => {
    const { shake, knockout } = feedback
    const dt = Math.max(0, Math.min(Number.isFinite(elapsed) ? elapsed : 0, 0.1))
    if (matchRuntime.snapshot.pauseReason === null) shake.step(dt)
    const { player, opponent } = matchRuntime.fighters
    const state = follow.current
    const reduced = feedback.reducedMotion
    const ease = (rate: number) => state.primed ? -Math.expm1(-dt * rate) : 1
    // Tight on the head, so the camera feels attached, but smooth enough to hide tracking jitter.
    const head = chasePivot([player.position[0], player.position[2]], [feedback.playerHead.x, feedback.playerHead.y, feedback.playerHead.z])
    state.pivot.x += (head[0] - state.pivot.x) * ease(reduced ? 4 : 10)
    state.pivot.y += (head[1] - state.pivot.y) * ease(reduced ? 4 : 10)
    state.pivot.z += (head[2] - state.pivot.z) * ease(reduced ? 4 : 10)
    state.opponentX += (opponent.position[0] - state.opponentX) * ease(6)
    state.opponentZ += (opponent.position[2] - state.opponentZ) * ease(6)
    state.primed = true
    const frame = getChaseCamera([state.pivot.x, state.pivot.y, state.pivot.z], [state.opponentX, state.opponentZ], width / Math.max(1, height))
    camera.position.fromArray(frame.position)
    lookTarget.fromArray(frame.target)

    // Rolls with the robot's sideways lean (head relative to its feet), up to about 4 degrees.
    viewDirection.subVectors(lookTarget, camera.position).normalize()
    const lean = (state.pivot.x - player.position[0]) * -viewDirection.z + (state.pivot.z - player.position[2]) * viewDirection.x
    state.roll += ((reduced ? 0 : -lean * 0.15) - state.roll) * ease(6)
    camera.position.addScaledVector(viewDirection, shake.push)

    const closeUp = knockout.closeUp
    if (closeUp > 0) {
      if (!state.inKnockout) { state.knockoutFrom.copy(camera.position); state.inKnockout = true }
      const { focus } = knockout
      focusTarget.set(focus.x, focus.y, focus.z)
      orbitPosition.fromArray(getKnockoutCamera([focus.x, focus.y, focus.z], [state.knockoutFrom.x, state.knockoutFrom.y, state.knockoutFrom.z], knockout.sweep))
      camera.position.lerp(orbitPosition, closeUp)
      lookTarget.lerp(focusTarget, closeUp)
    } else state.inKnockout = false

    if (shake.trauma <= 0) offset.current = { x: 0, y: 0, z: 0 }
    else shake.offset(offset.current)
    camera.position.x += offset.current.x
    camera.position.y += offset.current.y
    camera.position.z += offset.current.z
    camera.lookAt(lookTarget)
    camera.rotateZ(state.roll + shake.roll)
    // Recoiling widens the view for an instant; the knockout narrows it like a long lens.
    const fov = CHASE_CAMERA_FOV - shake.push * 25 - closeUp * 12
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix() }
  })
  return null
}

function ArenaFailure({ children, onRetry }: { children: ReactNode; onRetry: () => void }) {
  useEffect(() => { matchRuntime.suspend('view'); matchRuntime.setSceneFps(null) }, [])
  return <div className="arena-renderer-error" role="alert"><strong>Arena 3D indisponível</strong><p>{children}</p><button type="button" onClick={onRetry}>Reabrir arena 3D</button></div>
}

class ArenaBoundary extends Component<{ children: ReactNode; onRetry: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error, info: ErrorInfo) {
    matchRuntime.suspend('view')
    matchRuntime.setSceneFps(null)
    console.error('A arena 3D foi interrompida:', error, info.componentStack)
  }
  render() {
    if (this.state.failed) return <ArenaFailure onRetry={this.props.onRetry}>Verifique a aceleração gráfica do navegador. O combate foi pausado.</ArenaFailure>
    return this.props.children
  }
}

function ArenaCanvas() {
  const quality = useRobotStore((state) => state.quality)
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const [lost, setLost] = useState(false)
  const [revision, setRevision] = useState(0)
  const pendingExit = useRef<ReturnType<typeof setTimeout> | null>(null)
  const retry = () => { setLost(false); setRevision((value) => value + 1) }

  useEffect(() => {
    if (pendingExit.current !== null) { clearTimeout(pendingExit.current); pendingExit.current = null }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') { matchRuntime.suspend('hidden'); matchRuntime.setSceneFps(null) }
    }
    const onPageHide = () => { matchRuntime.suspend('hidden'); matchRuntime.setSceneFps(null) }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)
    onVisibility()
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      pendingExit.current = setTimeout(() => { matchRuntime.suspend('view'); matchRuntime.setSceneFps(null) }, 0)
    }
  }, [])

  useEffect(() => {
    if (!canvas) return
    const onLost = (event: Event) => {
      event.preventDefault()
      matchRuntime.suspend('view')
      matchRuntime.setSceneFps(null)
      setLost(true)
      setCanvas(null)
    }
    canvas.addEventListener('webglcontextlost', onLost)
    return () => canvas.removeEventListener('webglcontextlost', onLost)
  }, [canvas])

  return <div className="arena-canvas-shell" role="img" aria-label="Arena 3D: ringue de boxe com o robô do jogador e o adversário.">
    <ArenaBoundary key={revision} onRetry={retry}>
      {lost ? <ArenaFailure onRetry={retry}>A conexão com a GPU foi interrompida. Reabra a visualização e retome o combate pelos controles.</ArenaFailure>
        : <Canvas key={revision} frameloop="demand" camera={{ position: [-1.55, CHASE_HEAD_Y + 1.15, COMBAT_RULES.playerStartZ - 1.6], fov: CHASE_CAMERA_FOV, near: 0.1, far: 100 }}
          dpr={quality === 'light' ? 1 : [1, 1.5]} shadows={quality === 'balanced'}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          onCreated={({ gl }) => setCanvas(gl.domElement)}
          // Rendered inside the canvas element even when WebGL works, so it must have no side effects.
          fallback={<p>Ative a aceleração gráfica ou use um navegador com WebGL 2 para ver a arena.</p>}>
          <FrameLimiter />
          <ArenaWorld light={quality === 'light'} />
        </Canvas>}
    </ArenaBoundary>
  </div>
}

export default memo(ArenaCanvas)

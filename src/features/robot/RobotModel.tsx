import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import type { BufferGeometry, Group, Material } from 'three'
import type { HeadId, RobotLook, ShoulderId } from '../../types/customization'
import { DEFAULT_LOOK, RIVAL_APPEARANCES, appearanceOfLook } from '../customization/catalog'
import type { RobotAppearance } from '../customization/catalog'
import { applyRobotAppearance, applyRobotCondition, createRobotResources } from './robot-resources'
import type { RobotResources, RobotVariant } from './robot-resources'

/** Local rest axes point down -Y; +Z is forward and anatomical left is +X. */
export interface RobotRig {
  root: Group
  torso: Group
  head: Group
  leftShoulder: Group
  leftElbow: Group
  leftWrist: Group
  rightShoulder: Group
  rightElbow: Group
  rightWrist: Group
  leftHip: Group
  leftKnee: Group
  rightHip: Group
  rightKnee: Group
  /** Battle wear for this robot's own materials: damage and glow 0–1, flicker multiplies its lights. */
  condition: (damage: number, flicker: number, glow: number) => void
}

type Vector3Tuple = [number, number, number]
type GroupRef = RefObject<Group | null>

interface PartProps {
  geometry: BufferGeometry
  material: Material
  position?: Vector3Tuple
  rotation?: Vector3Tuple
  scale: Vector3Tuple
  name?: string
}

function Part(props: PartProps) {
  return <mesh {...props} castShadow receiveShadow />
}

/** Bolts, lights, decals and rods: too small to cast a visible shadow, so they skip the shadow pass. */
function Detail(props: PartProps) {
  return <mesh {...props} />
}

/** A hydraulic ram along local Y: dark sleeve on top, chrome rod below. */
function Piston({ x, z, top, bottom, radius = 0.03, resources: { geometries: g, materials: m } }: { x: number; z: number; top: number; bottom: number; radius?: number; resources: RobotResources }) {
  const length = top - bottom
  return <>
    <Detail geometry={g.cylinder} material={m.graphite} position={[x, top - length * 0.275, z]} scale={[radius, length * 0.55, radius]} />
    <Detail geometry={g.cylinder} material={m.chrome} position={[x, bottom + length * 0.25, z]} scale={[radius * 0.5, length * 0.5, radius * 0.5]} />
    <Detail geometry={g.cylinder} material={m.steel} position={[x, bottom, z]} scale={[radius * 0.85, 0.03, radius * 0.85]} />
  </>
}

/** Cosmetic plates only: joints, reach and hitboxes are shared by every style. */
function ShoulderPlates({ side, style, resources: { geometries: g, materials: m } }: { side: 1 | -1; style: ShoulderId; resources: RobotResources }) {
  if (style === 'light') return <>
    <Part geometry={g.armor} material={m.slate} position={[side * 0.03, 0.01, 0]} rotation={[0, 0, side * 0.12]} scale={[0.27, 0.22, 0.29]} />
    <Part geometry={g.armor} material={m.silver} position={[side * 0.05, 0.12, 0]} rotation={[0, 0, side * 0.22]} scale={[0.22, 0.06, 0.27]} />
    <Detail geometry={g.box} material={m.cyan} position={[side * 0.03, 0.05, 0.148]} scale={[0.13, 0.014, 0.008]} />
  </>
  if (style === 'heavy') return <>
    <Part geometry={g.wedge} material={m.slate} position={[side * 0.06, 0.06, 0]} scale={[side * 0.42, 0.38, 0.6]} />
    <Part geometry={g.armor} material={m.silver} position={[side * 0.08, 0.235, 0]} rotation={[0, 0, side * 0.28]} scale={[0.36, 0.08, 0.46]} />
    <Part geometry={g.armor} material={m.silver} position={[side * 0.25, 0.0, 0]} rotation={[0, 0, side * 0.06]} scale={[0.07, 0.32, 0.4]} />
    <Detail geometry={g.box} material={m.hazard} position={[side * 0.288, 0.0, 0]} scale={[0.01, 0.1, 0.3]} />
    {[-0.12, 0, 0.12].map((z) => <Detail key={z} geometry={g.cylinder} material={m.steel} position={[side * 0.08, 0.282, z]} rotation={[0, 0, side * 0.28]} scale={[0.022, 0.02, 0.022]} />)}
    <Detail geometry={g.box} material={m.cyan} position={[side * 0.06, 0.12, 0.222]} scale={[0.2, 0.02, 0.008]} />
  </>
  return <>
    <Part geometry={g.wedge} material={m.slate} position={[side * 0.05, 0.045, 0]} scale={[side * 0.34, 0.3, 0.5]} />
    <Part geometry={g.armor} material={m.silver} position={[side * 0.06, 0.19, 0]} rotation={[0, 0, side * 0.25]} scale={[0.3, 0.07, 0.38]} />
    <Detail geometry={g.box} material={m.hazard} position={[side * 0.238, 0.0, 0]} scale={[0.01, 0.09, 0.24]} />
    <Detail geometry={g.box} material={m.cyan} position={[side * 0.04, 0.1, 0.186]} scale={[0.16, 0.016, 0.008]} />
  </>
}

function HeadPlates({ style, resources: { geometries: g, materials: m } }: { style: HeadId; resources: RobotResources }) {
  return <>
    {style === 'twin' ? <>
      {[1, -1].map((side) => <group key={side}>
        <Detail geometry={g.cylinder} material={m.cyan} position={[side * 0.062, 0.072, 0.14]} rotation={[Math.PI / 2, 0, 0]} scale={[0.034, 0.02, 0.034]} />
        <Detail geometry={g.ring} material={m.steel} position={[side * 0.062, 0.072, 0.148]} scale={[0.043, 0.043, 0.043]} />
      </group>)}
    </> : <Detail geometry={g.armor} material={m.cyan} position={[0, 0.072, 0.146]} scale={[0.21, 0.03, 0.014]} />}
    {style === 'crest' && <>
      <Part geometry={g.wedge} material={m.silver} position={[0, 0.27, -0.03]} rotation={[0, Math.PI / 2, 0]} scale={[0.32, 0.2, 0.06]} />
      <Detail geometry={g.box} material={m.cyan} position={[0, 0.25, 0.128]} scale={[0.014, 0.08, 0.01]} />
    </>}
  </>
}

interface ArmProps {
  side: 1 | -1
  style: ShoulderId
  resources: RobotResources
  shoulderRef: GroupRef
  elbowRef: GroupRef
  wristRef: GroupRef
}

const FINGERS = [-0.081, -0.027, 0.027, 0.081] as const

function Arm({ side, style, resources, shoulderRef, elbowRef, wristRef }: ArmProps) {
  const { geometries: g, materials: m } = resources
  const name = side === 1 ? 'left' : 'right'
  return <group ref={shoulderRef} name={`${name}-shoulder`} position={[side * 0.53, 0.63, 0]}>
    <Part geometry={g.cylinder} material={m.mechanism} rotation={[0, 0, Math.PI / 2]} scale={[0.13, 0.25, 0.13]} />
    <ShoulderPlates side={side} style={style} resources={resources} />
    <Part geometry={g.cylinder} material={m.mechanism} position={[0, -0.245, 0]} scale={[0.075, 0.41, 0.075]} />
    <Part geometry={g.armor} material={m.silver} position={[side * 0.015, -0.255, -0.01]} rotation={[0, 0, -side * 0.05]} scale={[0.22, 0.28, 0.24]} />
    <Piston x={-side * 0.02} z={0.13} top={-0.1} bottom={-0.42} resources={resources} />
    <group ref={elbowRef} name={`${name}-elbow`} position={[0, -0.47, 0]}>
      <Part geometry={g.cylinder} material={m.mechanism} rotation={[0, 0, Math.PI / 2]} scale={[0.11, 0.25, 0.11]} />
      <Detail geometry={g.cylinder} material={m.steel} position={[side * 0.13, 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.08, 0.02, 0.08]} />
      <Part geometry={g.armor} material={m.silver} position={[0, 0.0, -0.11]} scale={[0.19, 0.15, 0.08]} />
      <Part geometry={g.cylinder} material={m.mechanism} position={[0, -0.215, 0]} scale={[0.075, 0.37, 0.075]} />
      <Part geometry={g.armor} material={m.slate} position={[0, -0.13, 0.01]} scale={[0.27, 0.2, 0.29]} />
      <Part geometry={g.armor} material={m.slate} position={[0, -0.3, 0.01]} scale={[0.32, 0.19, 0.33]} />
      <Part geometry={g.plate} material={m.silver} position={[0, -0.215, 0.168]} scale={[side * 0.25, 0.3, 0.12]} />
      <Detail geometry={g.box} material={m.orange} position={[side * 0.075, -0.2, 0.214]} scale={[0.022, 0.12, 0.008]} />
      <Piston x={side * 0.165} z={-0.02} top={-0.04} bottom={-0.36} radius={0.026} resources={resources} />
      <group ref={wristRef} name={`${name}-wrist`} position={[0, -0.43, 0]}>
        <Part geometry={g.cylinder} material={m.mechanism} scale={[0.085, 0.09, 0.085]} />
        <Detail geometry={g.ring} material={m.steel} position={[0, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.1, 0.1, 0.12]} />
        <Part geometry={g.armor} material={m.slate} position={[0, -0.135, 0.01]} scale={[0.24, 0.22, 0.26]} />
        <Part geometry={g.armor} material={m.silver} position={[0, -0.24, 0.025]} scale={[0.26, 0.06, 0.27]} />
        {FINGERS.map((x) => <Detail key={x} geometry={g.armor} material={m.silver} position={[x, -0.15, 0.14]} scale={[0.05, 0.16, 0.07]} />)}
        <Part geometry={g.armor} material={m.graphite} position={[-side * 0.125, -0.12, 0.06]} rotation={[0, 0, -side * 0.22]} scale={[0.07, 0.14, 0.12]} />
      </group>
    </group>
  </group>
}

interface LegProps {
  side: 1 | -1
  resources: RobotResources
  hipRef: GroupRef
  kneeRef: GroupRef
}

function Leg({ side, resources, hipRef, kneeRef }: LegProps) {
  const { geometries: g, materials: m } = resources
  const name = side === 1 ? 'left' : 'right'
  return <group ref={hipRef} name={`${name}-hip`} position={[side * 0.22, 1.05, 0]}>
    <Part geometry={g.sphere} material={m.mechanism} scale={[0.13, 0.125, 0.13]} />
    <Part geometry={g.cylinder} material={m.mechanism} position={[0, -0.235, 0]} scale={[0.085, 0.4, 0.085]} />
    <Part geometry={g.armor} material={m.slate} position={[0, -0.2, 0]} rotation={[0, 0, side * 0.03]} scale={[0.31, 0.36, 0.32]} />
    <Part geometry={g.plate} material={m.silver} position={[0, -0.2, 0.165]} scale={[side * 0.27, 0.32, 0.13]} />
    <Detail geometry={g.box} material={m.hazard} position={[side * 0.16, -0.16, 0]} scale={[0.01, 0.07, 0.2]} />
    <Piston x={0} z={-0.175} top={-0.06} bottom={-0.42} resources={resources} />
    <group ref={kneeRef} name={`${name}-knee`} position={[0, -0.47, 0]}>
      <Part geometry={g.cylinder} material={m.mechanism} rotation={[0, 0, Math.PI / 2]} scale={[0.11, 0.26, 0.11]} />
      <Part geometry={g.armor} material={m.silver} position={[0, 0.01, 0.14]} rotation={[-0.2, 0, 0]} scale={[0.23, 0.18, 0.12]} />
      <Part geometry={g.cylinder} material={m.mechanism} position={[0, -0.22, 0]} scale={[0.075, 0.36, 0.075]} />
      <Part geometry={g.armor} material={m.slate} position={[0, -0.23, 0]} scale={[0.25, 0.33, 0.28]} />
      <Part geometry={g.plate} material={m.silver} position={[0, -0.22, 0.155]} scale={[side * 0.22, 0.3, 0.12]} />
      <Detail geometry={g.box} material={m.cyan} position={[side * 0.062, -0.23, 0.2]} scale={[0.016, 0.16, 0.007]} />
      <Part geometry={g.armor} material={m.graphite} position={[0, -0.18, -0.125]} scale={[0.17, 0.22, 0.1]} />
      <Piston x={0} z={-0.155} top={-0.05} bottom={-0.36} radius={0.026} resources={resources} />
      <Part geometry={g.cylinder} material={m.steel} position={[0, -0.4, 0]} scale={[0.08, 0.1, 0.08]} />
      <Part geometry={g.armor} material={m.slate} position={[0, -0.48, 0.08]} scale={[0.3, 0.18, 0.46]} />
      <Part geometry={g.armor} material={m.rubber} position={[0, -0.555, 0.085]} scale={[0.31, 0.05, 0.48]} />
      <Part geometry={g.armor} material={m.silver} position={[0, -0.49, 0.27]} scale={[0.29, 0.13, 0.15]} />
      <Part geometry={g.armor} material={m.graphite} position={[0, -0.47, -0.13]} scale={[0.22, 0.12, 0.1]} />
    </group>
  </group>
}

const ABS = [[0.05, 0.32], [0.14, 0.36], [0.23, 0.42]] as const

/** A replaceable, original procedural rig. Root at floor 0; torso pivot at y=1.20. */
/** The player variant follows `look`; the opponent variant shows `appearance` (VULCAN-07 by default). */
export function RobotModel({ rigRef, variant = 'player', look = DEFAULT_LOOK, appearance }: {
  rigRef: RefObject<RobotRig | null>
  variant?: RobotVariant
  look?: RobotLook
  appearance?: RobotAppearance
}) {
  const resources = useMemo(() => createRobotResources(variant), [variant])
  const style = useMemo(() => variant === 'player' ? appearanceOfLook(look) : appearance ?? RIVAL_APPEARANCES.vulcan, [variant, look, appearance])
  useLayoutEffect(() => applyRobotAppearance(resources, style), [resources, style])
  const { geometries: g, materials: m } = resources
  const pendingDisposals = useRef(new Map<RobotResources, ReturnType<typeof setTimeout>>())
  const root = useRef<Group>(null)
  const torso = useRef<Group>(null)
  const head = useRef<Group>(null)
  const leftShoulder = useRef<Group>(null)
  const leftElbow = useRef<Group>(null)
  const leftWrist = useRef<Group>(null)
  const rightShoulder = useRef<Group>(null)
  const rightElbow = useRef<Group>(null)
  const rightWrist = useRef<Group>(null)
  const leftHip = useRef<Group>(null)
  const leftKnee = useRef<Group>(null)
  const rightHip = useRef<Group>(null)
  const rightKnee = useRef<Group>(null)

  useLayoutEffect(() => {
    if (!root.current || !torso.current || !head.current
      || !leftShoulder.current || !leftElbow.current || !leftWrist.current
      || !rightShoulder.current || !rightElbow.current || !rightWrist.current
      || !leftHip.current || !leftKnee.current || !rightHip.current || !rightKnee.current) return
    const rig: RobotRig = {
      root: root.current, torso: torso.current, head: head.current,
      leftShoulder: leftShoulder.current, leftElbow: leftElbow.current, leftWrist: leftWrist.current,
      rightShoulder: rightShoulder.current, rightElbow: rightElbow.current, rightWrist: rightWrist.current,
      leftHip: leftHip.current, leftKnee: leftKnee.current, rightHip: rightHip.current, rightKnee: rightKnee.current,
      condition: (damage, flicker, glow) => applyRobotCondition(resources, damage, flicker, glow),
    }
    rigRef.current = rig
    return () => { if (rigRef.current === rig) rigRef.current = null }
  }, [rigRef, resources])

  useEffect(() => {
    // React StrictMode replays effect setup/cleanup. Cancel the provisional disposal on replay.
    const disposals = pendingDisposals.current
    const pending = disposals.get(resources)
    if (pending !== undefined) { clearTimeout(pending); disposals.delete(resources) }
    return () => {
      const timer = setTimeout(() => {
        resources.dispose()
        disposals.delete(resources)
      }, 0)
      disposals.set(resources, timer)
    }
  }, [resources])

  return <group ref={root} name="steel-sync-root" dispose={null}>
    <group name="pelvis" position={[0, 1.07, 0]}>
      <Part geometry={g.armor} material={m.graphite} scale={[0.6, 0.24, 0.36]} />
      <Part geometry={g.armor} material={m.slate} position={[0.2, -0.04, 0.17]} rotation={[0, -0.1, -0.12]} scale={[0.25, 0.22, 0.13]} />
      <Part geometry={g.armor} material={m.slate} position={[-0.2, -0.04, 0.17]} rotation={[0, 0.1, 0.12]} scale={[0.25, 0.22, 0.13]} />
      <Part geometry={g.armor} material={m.silver} position={[0, 0, 0.2]} scale={[0.15, 0.13, 0.07]} />
      <Detail geometry={g.armor} material={m.steel} position={[0, 0.1, 0]} scale={[0.66, 0.05, 0.38]} />
      <Detail geometry={g.box} material={m.hazard} position={[0, 0.1, 0.192]} scale={[0.2, 0.04, 0.01]} />
    </group>
    <Leg side={1} resources={resources} hipRef={leftHip} kneeRef={leftKnee} />
    <Leg side={-1} resources={resources} hipRef={rightHip} kneeRef={rightKnee} />

    <group ref={torso} name="torso" position={[0, 1.2, 0]}>
      <Part geometry={g.cylinder} material={m.mechanism} position={[0, 0.16, -0.04]} scale={[0.1, 0.34, 0.1]} />
      {ABS.map(([y, width]) => <group key={y}>
        <Part geometry={g.armor} material={m.graphite} position={[0, y, 0.02]} scale={[width, 0.075, 0.25]} />
        <Detail geometry={g.armor} material={m.silver} position={[0, y, 0.14]} scale={[width * 0.5, 0.055, 0.04]} />
      </group>)}
      {([1, -1] as const).map((side) => <group key={side}>
        <Piston x={side * 0.2} z={0} top={0.34} bottom={0} radius={0.028} resources={resources} />
        <Detail geometry={g.cable} material={m.rubber} position={[side * 0.15, 0.16, -0.1]} scale={[side * 0.3, 0.36, -0.3]} />
      </group>)}

      <Part geometry={g.chest} material={m.slate} position={[0, 0.6, -0.01]} scale={[0.84, 0.6, 0.5]} />
      <Part geometry={g.plate} material={m.silver} position={[0.2, 0.66, 0.17]} rotation={[-0.05, 0.12, -0.08]} scale={[0.36, 0.34, 0.14]} />
      <Part geometry={g.plate} material={m.silver} position={[-0.2, 0.66, 0.17]} rotation={[-0.05, -0.12, 0.08]} scale={[-0.36, 0.34, 0.14]} />
      <Detail geometry={g.box} material={m.orange} position={[0.25, 0.79, 0.235]} rotation={[0, 0.12, -0.08]} scale={[0.12, 0.022, 0.01]} />
      <Detail geometry={g.box} material={m.orange} position={[-0.25, 0.79, 0.235]} rotation={[0, -0.12, 0.08]} scale={[0.12, 0.022, 0.01]} />
      <Part geometry={g.armor} material={m.graphite} position={[0, 0.5, 0.19]} scale={[0.13, 0.3, 0.08]} />
      <Detail geometry={g.box} material={m.hazard} position={[0, 0.36, 0.188]} scale={[0.3, 0.045, 0.02]} />
      <Part geometry={g.cylinder} material={m.mechanism} position={[0, 0.62, 0.235]} rotation={[Math.PI / 2, 0, 0]} scale={[0.085, 0.03, 0.085]} />
      <Detail geometry={g.ring} material={m.steel} position={[0, 0.62, 0.255]} scale={[0.068, 0.068, 0.068]} />
      <Detail geometry={g.cylinder} material={m.cyan} position={[0, 0.62, 0.255]} rotation={[Math.PI / 2, 0, 0]} scale={[0.045, 0.01, 0.045]} />

      <Part geometry={g.wedge} material={m.silver} position={[0.33, 0.9, -0.03]} scale={[0.28, 0.16, 0.4]} />
      <Part geometry={g.wedge} material={m.silver} position={[-0.33, 0.9, -0.03]} scale={[-0.28, 0.16, 0.4]} />
      <Part geometry={g.armor} material={m.slate} position={[0, 0.84, -0.2]} scale={[0.5, 0.22, 0.16]} />
      <Part geometry={g.armor} material={m.slate} position={[0, 0.55, -0.2]} scale={[0.62, 0.42, 0.12]} />
      {[0.44, 0.51, 0.58].map((y) => <Detail key={y} geometry={g.box} material={m.mechanism} position={[0, y, -0.265]} scale={[0.3, 0.026, 0.014]} />)}
      <Detail geometry={g.cylinder} material={m.steel} position={[0.14, 0.95, -0.25]} scale={[0.035, 0.22, 0.035]} />
      <Detail geometry={g.cylinder} material={m.steel} position={[-0.14, 0.95, -0.25]} scale={[0.035, 0.22, 0.035]} />
      <Part geometry={g.cylinder} material={m.mechanism} position={[0, 0.88, 0]} scale={[0.075, 0.16, 0.075]} />

      <group ref={head} name="head" position={[0, 0.96, 0]}>
        {/* Sits low between the collar plates, the brawler stance of the reference robots. */}
        <group position={[0, 0.075, 0]}>
        <Part geometry={g.armor} material={m.slate} position={[0, 0.06, -0.01]} scale={[0.28, 0.25, 0.27]} />
        <Part geometry={g.armor} material={m.silver} position={[0, 0.16, 0]} rotation={[-0.08, 0, 0]} scale={[0.3, 0.08, 0.29]} />
        <Detail geometry={g.armor} material={m.mechanism} position={[0, 0.07, 0.115]} scale={[0.24, 0.09, 0.06]} />
        <HeadPlates style={style.head} resources={resources} />
        <Part geometry={g.armor} material={m.silver} position={[0, -0.035, 0.08]} rotation={[-0.12, 0, 0]} scale={[0.22, 0.09, 0.15]} />
        {[-0.02, -0.042, -0.064].map((y) => <Detail key={y} geometry={g.box} material={m.mechanism} position={[0, y, 0.158]} rotation={[-0.12, 0, 0]} scale={[0.13, 0.008, 0.012]} />)}
        <Detail geometry={g.cylinder} material={m.steel} position={[0.15, 0.06, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.06, 0.035, 0.06]} />
        <Detail geometry={g.cylinder} material={m.steel} position={[-0.15, 0.06, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.06, 0.035, 0.06]} />
        </group>
      </group>
      <Arm side={1} style={style.shoulders} resources={resources} shoulderRef={leftShoulder} elbowRef={leftElbow} wristRef={leftWrist} />
      <Arm side={-1} style={style.shoulders} resources={resources} shoulderRef={rightShoulder} elbowRef={rightElbow} wristRef={rightWrist} />
    </group>
  </group>
}

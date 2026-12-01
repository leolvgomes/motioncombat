import { useLayoutEffect, useRef } from 'react'
import type { JSX } from 'react'
import { Color, Matrix4, Vector3 } from 'three'
import type { BufferGeometry, InstancedMesh, Material } from 'three'
import type { ArenaId } from '../../types/customization'
import type { ArenaResources } from './arena-resources'

type Triple = [number, number, number]

/** Square boxing ring. The fighters never leave its middle, so the ropes are scenery only. */
export const RING = Object.freeze({ half: 2.7, centerZ: 0.6, base: 0.6, post: 1.55, ropes: [0.5, 0.9, 1.3] as const })
export const FLOOR_Y = -RING.base
const CZ = RING.centerZ

function Part({ geometry, material, position, scale, rotation, shadow = false }: {
  geometry: BufferGeometry; material: Material; position: Triple; scale: Triple; rotation?: Triple; shadow?: boolean
}) {
  return <mesh geometry={geometry} material={material} position={position} scale={scale} rotation={rotation} receiveShadow={shadow} />
}

/** Deterministic noise, so every visit to an arena shows the same crowd. */
function random(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

export function Ring({ resources: { geometries: g, materials: m } }: { resources: ArenaResources }) {
  const { half, post } = RING
  const width = half * 2
  const corners: readonly [x: number, z: number, pad: Material][] = [
    // Player's corner is behind it on the left of the third-person view; the opponent's is diagonally across.
    [half, CZ - half, m.playerPad], [-half, CZ - half, m.neutralPad], [-half, CZ + half, m.opponentPad], [half, CZ + half, m.neutralPad],
  ]
  return <>
    <Part geometry={g.box} material={m.apron} position={[0, -RING.base / 2 - 0.02, CZ]} scale={[width + 0.5, RING.base - 0.04, width + 0.5]} />
    <Part geometry={g.box} material={m.mat} position={[0, -0.02, CZ]} scale={[width + 0.6, 0.04, width + 0.6]} shadow />
    {[0, 1, 2, 3].map((side) => {
      const angle = side * Math.PI / 2
      const distance = half + 0.26
      return <Part key={side} geometry={g.plane} material={m.skirt} rotation={[0, angle, 0]}
        position={[Math.sin(angle) * distance, -RING.base / 2 - 0.02, CZ + Math.cos(angle) * distance]} scale={[width + 0.5, RING.base - 0.06, 1]} />
    })}
    {corners.map(([x, z, pad]) => <group key={`${x}-${z}`} position={[x, 0, z]}>
      <Part geometry={g.column} material={m.post} position={[0, post / 2, 0]} scale={[0.075, post, 0.075]} />
      <Part geometry={g.box} material={pad} position={[-Math.sign(x) * 0.1, 0.9, -Math.sign(z - CZ) * 0.1]} rotation={[0, Math.PI / 4, 0]} scale={[0.24, 1.05, 0.12]} />
    </group>)}
    {RING.ropes.flatMap((height, level) => [0, 1, 2, 3].map((side) => {
      const along = side % 2 === 0
      const sign = side < 2 ? -1 : 1
      const material = level === 1 ? m.ropeMiddle : m.rope
      return <Part key={`${level}-${side}`} geometry={g.rope} material={material}
        position={along ? [0, height, CZ + sign * half] : [sign * half, height, CZ]}
        rotation={along ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]} scale={[0.028, width, 0.028]} />
    }))}
  </>
}

interface CrowdSpot { readonly x: number; readonly y: number; readonly z: number; readonly turn: number; readonly scale: number }

const crowdMatrix = new Matrix4()
const crowdColor = new Color()
const crowdTint = new Color()
const crowdScale = new Vector3()

function Crowd({ resources: { geometries: g, materials: m, theme }, spots, seed }: { resources: ArenaResources; spots: readonly CrowdSpot[]; seed: number }) {
  const mesh = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const crowd = mesh.current
    if (!crowd) return
    const next = random(seed)
    const base = new Color(theme.colors.crowd)
    spots.forEach((spot, index) => {
      crowdMatrix.makeRotationY(spot.turn).scale(crowdScale.setScalar(spot.scale))
      crowdMatrix.setPosition(spot.x, spot.y, spot.z)
      crowd.setMatrixAt(index, crowdMatrix)
      // Mostly dark clothes, with a few shirts in the team colours.
      const pick = next()
      crowdTint.set(pick > 0.94 ? '#b8501f' : pick > 0.88 ? '#2b8f99' : pick > 0.6 ? '#3a3e48' : '#1c1d22')
      crowd.setColorAt(index, crowdColor.copy(base).lerp(crowdTint, 0.15 + next() * 0.3))
    })
    crowd.count = spots.length
    crowd.instanceMatrix.needsUpdate = true
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true
  }, [spots, seed, theme])
  return <instancedMesh ref={mesh} args={[g.person, m.crowd, spots.length]} />
}

/** Azimuths (from the ring centre) the two cameras look through; nobody stands there. */
const CAMERA_LANES = [Math.atan2(0, -1), Math.atan2(-7.4, 5.1)] as const

function inCameraLane(x: number, z: number): boolean {
  const angle = Math.atan2(x, z - CZ)
  return CAMERA_LANES.some((lane) => Math.abs(Math.atan2(Math.sin(angle - lane), Math.cos(angle - lane))) < 0.62)
}

function standingCrowd(seed: number, count: number, inner: number, outer: number): CrowdSpot[] {
  const next = random(seed)
  const spots: CrowdSpot[] = []
  for (let attempt = 0; spots.length < count && attempt < count * 8; attempt++) {
    const angle = next() * Math.PI * 2
    const radius = inner + next() * (outer - inner)
    const x = Math.sin(angle) * radius
    const z = CZ + Math.cos(angle) * radius
    if (inCameraLane(x, z)) continue
    if (spots.some((spot) => Math.hypot(spot.x - x, spot.z - z) < 0.5)) continue
    const scale = 1.05 + next() * 0.25
    spots.push({ x, y: FLOOR_Y + 0.5 * scale, z, turn: Math.atan2(-x, CZ - z), scale })
  }
  return spots
}

const STADIUM_TIERS = 6
const TIER_DEPTH = 0.95
const TIER_RISE = 0.55
const STADIUM_INNER = 7

function seatedCrowd(seed: number): CrowdSpot[] {
  const next = random(seed)
  const spots: CrowdSpot[] = []
  for (let tier = 0; tier < STADIUM_TIERS; tier++) {
    const distance = STADIUM_INNER + tier * TIER_DEPTH + TIER_DEPTH / 2
    const top = FLOOR_Y + (tier + 1) * TIER_RISE
    for (let side = 0; side < 4; side++) {
      const angle = side * Math.PI / 2
      for (let along = -distance + 0.4; along <= distance - 0.4; along += 0.5) {
        if (next() < 0.14) continue
        const x = Math.sin(angle) * distance + Math.cos(angle) * along
        const z = CZ + Math.cos(angle) * distance - Math.sin(angle) * along
        const scale = 0.72 + next() * 0.14
        spots.push({ x, y: top + 0.51 * scale, z, turn: angle + Math.PI + (next() - 0.5) * 0.5, scale })
      }
    }
  }
  return spots
}

const STADIUM_CROWD = seatedCrowd(11)
const WAREHOUSE_CROWD = standingCrowd(7, 70, RING.half + 1.3, RING.half + 3.6)

function Room({ resources: { geometries: g, materials: m }, size, height }: { resources: ArenaResources; size: number; height: number }) {
  const y = FLOOR_Y + height / 2
  return <>
    <Part geometry={g.box} material={m.wall} position={[0, y, CZ + size]} scale={[size * 2, height, 0.2]} />
    <Part geometry={g.box} material={m.wall} position={[0, y, CZ - size]} scale={[size * 2, height, 0.2]} />
    <Part geometry={g.box} material={m.wall} position={[size, y, CZ]} scale={[0.2, height, size * 2]} />
    <Part geometry={g.box} material={m.wall} position={[-size, y, CZ]} scale={[0.2, height, size * 2]} />
    <Part geometry={g.box} material={m.ceiling} position={[0, FLOOR_Y + height, CZ]} scale={[size * 2, 0.2, size * 2]} />
  </>
}

function HangingLamp({ resources: { geometries: g, materials: m }, position, drop, size = 0.42 }: { resources: ArenaResources; position: Triple; drop: number; size?: number }) {
  return <group position={position}>
    <Part geometry={g.column} material={m.beam} position={[0, drop / 2, 0]} scale={[0.012, drop, 0.012]} />
    <Part geometry={g.shade} material={m.shade} position={[0, 0, 0]} scale={[size, size * 0.6, size]} />
    <Part geometry={g.sphere} material={m.lamp} position={[0, -size * 0.18, 0]} scale={[size * 0.28, size * 0.28, size * 0.28]} />
  </group>
}

function GymBackdrop({ resources }: { resources: ArenaResources }) {
  const { geometries: g, materials: m } = resources
  // Wide enough that the side camera stays inside the walls.
  const size = 9.6
  const height = 5
  const top = FLOOR_Y + height
  return <>
    <Room resources={resources} size={size} height={height} />
    {[-6, -2, 2, 6].map((x) => <Part key={x} geometry={g.box} material={m.beam} position={[x, top - 0.28, CZ]} scale={[0.28, 0.36, size * 2]} />)}
    {[-3.2, 3.6].map((x) => <Part key={x} geometry={g.rope} material={m.trim} position={[x, top - 0.75, CZ]} rotation={[Math.PI / 2, 0, 0]} scale={[0.09, size * 2, 0.09]} />)}
    {[-7.2, -3.6, 0, 3.6, 7.2].flatMap((along) => [
      <Part key={`f${along}`} geometry={g.box} material={m.trim} position={[along, FLOOR_Y + height / 2, CZ + size - 0.16]} scale={[0.34, height, 0.16]} />,
      <Part key={`s${along}`} geometry={g.box} material={m.trim} position={[size - 0.16, FLOOR_Y + height / 2, CZ + along]} scale={[0.16, height, 0.34]} />,
    ])}
    <Part geometry={g.plane} material={m.banner} position={[0, 1.9, CZ + size - 0.26]} rotation={[0, Math.PI, 0]} scale={[6.4, 3.2, 1]} />
    <Part geometry={g.plane} material={m.banner} position={[size - 0.26, 2.3, CZ - 1.2]} rotation={[0, -Math.PI / 2, 0]} scale={[6.4, 3.2, 1]} />
    <Part geometry={g.plane} material={m.glass} position={[0, top - 0.11, CZ]} rotation={[Math.PI / 2, 0, 0]} scale={[1.6, 1.6, 1]} />
    {[[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]].map(([x, z]) => <HangingLamp key={`${x}${z}`} resources={resources} position={[x!, 3.55, CZ + z!]} drop={top - 3.55} />)}
    {[-2.6, 0, 2.6].map((z, index) => <group key={z} position={[5.2, 0, CZ + z]}>
      <Part geometry={g.column} material={m.beam} position={[0, top - 0.95, 0]} scale={[0.015, 1.9, 0.015]} />
      <Part geometry={g.column} material={index === 1 ? m.propB : m.propA} position={[0, 1.55, 0]} scale={[0.34, 1.5, 0.34]} />
      <Part geometry={g.column} material={m.beam} position={[0, 2.33, 0]} scale={[0.36, 0.06, 0.36]} />
    </group>)}
    {[-6.4, -5.8, -5.2, -4.6, -4].map((x) => <group key={x} position={[x, FLOOR_Y + 1.05, CZ + size - 0.45]}>
      <Part geometry={g.box} material={m.trim} position={[0, 0, 0]} scale={[0.56, 2.1, 0.5]} />
      <Part geometry={g.box} material={m.beam} position={[0, 0.5, -0.26]} scale={[0.4, 0.05, 0.01]} />
    </group>)}
    <Part geometry={g.box} material={m.propB} position={[-4.6, FLOOR_Y + 0.25, CZ - 3]} scale={[0.5, 0.5, 2.4]} />
  </>
}

function StadiumBackdrop({ resources }: { resources: ArenaResources }) {
  const { geometries: g, materials: m } = resources
  const truss = 5.6
  const screenDistance = STADIUM_INNER + STADIUM_TIERS * TIER_DEPTH + 0.6
  return <>
    {Array.from({ length: STADIUM_TIERS }, (_, tier) => {
      const distance = STADIUM_INNER + tier * TIER_DEPTH + TIER_DEPTH / 2
      const height = (tier + 1) * TIER_RISE
      return [0, 1, 2, 3].map((side) => {
        const angle = side * Math.PI / 2
        return <Part key={`${tier}-${side}`} geometry={g.box} material={m.wall} rotation={[0, angle, 0]}
          position={[Math.sin(angle) * distance, FLOOR_Y + height / 2, CZ + Math.cos(angle) * distance]} scale={[distance * 2 + TIER_DEPTH, height, TIER_DEPTH]} />
      })
    })}
    {[0, 1, 2, 3].map((side) => {
      const angle = side * Math.PI / 2
      const distance = STADIUM_INNER - 0.02
      return <Part key={side} geometry={g.box} material={side % 2 ? m.accentCool : m.accent} rotation={[0, angle, 0]}
        position={[Math.sin(angle) * distance, FLOOR_Y + 0.42, CZ + Math.cos(angle) * distance]} scale={[distance * 2, 0.08, 0.04]} />
    })}
    <Crowd resources={resources} spots={STADIUM_CROWD} seed={3} />
    {[-1, 1].flatMap((side) => [
      <Part key={`x${side}`} geometry={g.box} material={m.beam} position={[0, truss, CZ + side * 3.2]} scale={[6.6, 0.22, 0.22]} />,
      <Part key={`z${side}`} geometry={g.box} material={m.beam} position={[side * 3.2, truss, CZ]} scale={[0.22, 0.22, 6.6]} />,
    ])}
    {[[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]].map(([x, z]) => <group key={`${x}${z}`} position={[x!, truss - 0.2, CZ + z!]}>
      <Part geometry={g.column} material={m.post} position={[0, 0, 0]} scale={[0.16, 0.3, 0.16]} />
      <Part geometry={g.column} material={m.lamp} position={[0, -0.16, 0]} scale={[0.12, 0.02, 0.12]} />
    </group>)}
    <Part geometry={g.beam} material={m.spot} position={[0, (truss + FLOOR_Y) / 2, CZ]} scale={[2.9, truss - FLOOR_Y, 2.9]} />
    <Part geometry={g.plane} material={m.banner} position={[0, 4.6, CZ + screenDistance]} rotation={[0, Math.PI, 0]} scale={[8, 4.5, 1]} />
    <Part geometry={g.box} material={m.trim} position={[0, 4.6, CZ + screenDistance + 0.12]} scale={[8.3, 4.8, 0.2]} />
    <Part geometry={g.plane} material={m.banner} position={[screenDistance, 4.6, CZ - 1]} rotation={[0, -Math.PI / 2, 0]} scale={[8, 4.5, 1]} />
    <Part geometry={g.box} material={m.trim} position={[screenDistance + 0.12, 4.6, CZ - 1]} scale={[0.2, 4.8, 8.3]} />
  </>
}

const CONTAINERS: readonly (readonly [x: number, z: number, turn: number, stack: number, material: 'propA' | 'propB' | 'trim'])[] = [
  [7.4, 5.8, 0.15, 2, 'propA'], [-7.6, 6.4, -0.3, 1, 'propB'], [8.2, -2.4, 1.45, 1, 'trim'], [-2.5, 9, 1.5, 1, 'propB'], [3.4, 9.2, 1.6, 2, 'trim'],
]

function WarehouseBackdrop({ resources }: { resources: ArenaResources }) {
  const { geometries: g, materials: m } = resources
  const size = 11
  const height = 8
  const top = FLOOR_Y + height
  return <>
    <Room resources={resources} size={size} height={height} />
    {[-8, -4, 0, 4, 8].flatMap((along) => [
      <Part key={`f${along}`} geometry={g.box} material={m.beam} position={[along, FLOOR_Y + height / 2, CZ + size - 0.3]} scale={[0.36, height, 0.36]} />,
      <Part key={`s${along}`} geometry={g.box} material={m.beam} position={[size - 0.3, FLOOR_Y + height / 2, CZ + along]} scale={[0.36, height, 0.36]} />,
      <Part key={`t${along}`} geometry={g.box} material={m.beam} position={[along, top - 0.5, CZ]} scale={[0.26, 0.5, size * 2]} />,
      <Part key={`w${along}`} geometry={g.plane} material={m.glass} position={[along + 2, top - 1.6, CZ + size - 0.12]} rotation={[0, Math.PI, 0]} scale={[2.6, 0.9, 1]} />,
      <Part key={`v${along}`} geometry={g.plane} material={m.glass} position={[size - 0.12, top - 1.6, CZ + along + 2]} rotation={[0, -Math.PI / 2, 0]} scale={[2.6, 0.9, 1]} />,
    ])}
    {CONTAINERS.map(([x, z, turn, stack, material]) => <group key={`${x}${z}`} position={[x, FLOOR_Y, CZ + z]} rotation={[0, turn, 0]}>
      {Array.from({ length: stack }, (_, level) => <group key={level} position={[0, 1.3 + level * 2.6, 0]}>
        <Part geometry={g.box} material={m[material]} position={[0, 0, 0]} scale={[2.4, 2.56, 6]} />
        {[-2.2, -1.1, 0, 1.1, 2.2].map((rib) => <Part key={rib} geometry={g.box} material={m.beam} position={[-1.22, 0, rib]} scale={[0.04, 2.4, 0.08]} />)}
      </group>)}
    </group>)}
    <Part geometry={g.plane} material={m.banner} position={[-5.5, 2.4, CZ + size - 0.25]} rotation={[0, Math.PI, 0]} scale={[3.2, 3.2, 1]} />
    {[[4.8, -5.4, true], [-5.6, 3.6, true], [5.6, 2.8, false], [-4.4, -3.9, false]].map(([x, z, fire]) => <group key={`${x}${z}`} position={[x as number, FLOOR_Y + 0.45, CZ + (z as number)]}>
      <Part geometry={g.column} material={m.propB} position={[0, 0, 0]} scale={[0.3, 0.9, 0.3]} />
      {fire && <Part geometry={g.column} material={m.lamp} position={[0, 0.46, 0]} scale={[0.27, 0.04, 0.27]} />}
    </group>)}
    <group position={[0, 4.2, CZ]}>
      {[-1, 1].map((side) => <Part key={side} geometry={g.column} material={m.beam} position={[side * 1.1, (top - 4.2) / 2, 0]} scale={[0.015, top - 4.2, 0.015]} />)}
      <Part geometry={g.box} material={m.shade} position={[0, 0.06, 0]} scale={[2.6, 0.14, 1.3]} />
      <Part geometry={g.plane} material={m.lamp} position={[0, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[2.4, 1.1, 1]} />
    </group>
    <Part geometry={g.beam} material={m.spot} position={[0, (4.2 + FLOOR_Y) / 2, CZ]} scale={[2.4, 4.2 - FLOOR_Y, 2.4]} />
    <Crowd resources={resources} spots={WAREHOUSE_CROWD} seed={5} />
  </>
}

export const BACKDROPS: Readonly<Record<ArenaId, (props: { resources: ArenaResources }) => JSX.Element>> = {
  gym: GymBackdrop, stadium: StadiumBackdrop, warehouse: WarehouseBackdrop,
}

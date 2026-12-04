import { BoxGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, ExtrudeGeometry, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three'
import type { Texture } from 'three'
import type { RobotLook } from '../../types/customization'
import { appearanceOfLook } from '../customization/catalog'
import type { RobotAppearance } from '../customization/catalog'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export type RobotVariant = 'player' | 'opponent'

function extruded(points: readonly (readonly [number, number])[], bevel: number): ExtrudeGeometry {
  const outline = new Shape()
  outline.moveTo(points[0]![0], points[0]![1])
  for (const [x, y] of points.slice(1)) outline.lineTo(x, y)
  outline.closePath()
  const geometry = new ExtrudeGeometry(outline, {
    depth: 0.6, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel,
    bevelSegments: 2, steps: 1, curveSegments: 1,
  })
  geometry.center()
  return geometry
}

/** A seeded generator keeps every robot's scratches identical between sessions and screenshots. */
function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

function canvas(width: number, height: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  const element = document.createElement('canvas')
  element.width = width
  element.height = height
  return element.getContext('2d')
}

function texture(context: CanvasRenderingContext2D): Texture {
  const result = new CanvasTexture(context.canvas)
  result.colorSpace = SRGBColorSpace
  result.anisotropy = 4
  return result
}

/**
 * Worn paint, painted once at start-up. Every face of a plate maps the whole square, so the darker
 * rim reads as grime in the seams and the light streaks as chipped edges.
 */
function wearTexture(): Texture | null {
  const context = canvas(256, 256)
  if (!context) return null
  const random = seeded(7)
  context.fillStyle = '#ececec'
  context.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2600; i += 1) {
    const shade = 200 + Math.floor(random() * 55)
    context.fillStyle = `rgba(${shade},${shade},${shade},0.5)`
    context.fillRect(random() * 256, random() * 256, 1 + random() * 3, 1 + random() * 3)
  }
  const rim = context.createRadialGradient(128, 128, 70, 128, 128, 190)
  rim.addColorStop(0, 'rgba(40,34,28,0)')
  rim.addColorStop(1, 'rgba(40,34,28,0.55)')
  context.fillStyle = rim
  context.fillRect(0, 0, 256, 256)
  context.lineCap = 'round'
  for (let i = 0; i < 46; i += 1) {
    const x = random() * 256
    const y = random() * 256
    const length = 6 + random() * 34
    const angle = random() * Math.PI
    context.strokeStyle = random() < 0.6 ? 'rgba(255,255,255,0.55)' : 'rgba(30,26,22,0.45)'
    context.lineWidth = 0.6 + random() * 1.4
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length)
    context.stroke()
  }
  for (let i = 0; i < 7; i += 1) {
    const x = 20 + random() * 216
    const top = random() * 120
    const streak = context.createLinearGradient(0, top, 0, top + 130)
    streak.addColorStop(0, 'rgba(70,52,36,0.28)')
    streak.addColorStop(1, 'rgba(70,52,36,0)')
    context.fillStyle = streak
    context.fillRect(x, top, 3 + random() * 6, 130)
  }
  context.strokeStyle = 'rgba(25,22,20,0.6)'
  context.lineWidth = 2
  context.strokeRect(18, 18, 220, 220)
  context.fillStyle = 'rgba(25,22,20,0.7)'
  for (const [x, y] of [[30, 30], [226, 30], [30, 226], [226, 226]] as const) {
    context.beginPath()
    context.arc(x, y, 4, 0, Math.PI * 2)
    context.fill()
  }
  const result = texture(context)
  result.wrapS = RepeatWrapping
  result.wrapT = RepeatWrapping
  return result
}

/** Orange and black warning stripes, the ring-side colours of the STEEL SYNC brand. */
function hazardTexture(): Texture | null {
  const context = canvas(128, 128)
  if (!context) return null
  context.fillStyle = '#ed7b46'
  context.fillRect(0, 0, 128, 128)
  context.fillStyle = '#111417'
  for (let x = -128; x < 256; x += 32) {
    context.beginPath()
    context.moveTo(x, 128)
    context.lineTo(x + 16, 128)
    context.lineTo(x + 144, 0)
    context.lineTo(x + 128, 0)
    context.closePath()
    context.fill()
  }
  return texture(context)
}

/** Geometry is authored once and scaled by each armor or mechanism instance. */
export function createRobotResources(variant: RobotVariant = 'player') {
  const cable = new TubeGeometry(new CatmullRomCurve3([
    new Vector3(0, 0.5, 0), new Vector3(0.35, 0.15, 0.2), new Vector3(0.2, -0.2, 0.25), new Vector3(0, -0.5, 0),
  ]), 12, 0.06, 6, false)

  const geometries = {
    armor: new RoundedBoxGeometry(1, 1, 1, 2, 0.09),
    box: new BoxGeometry(1, 1, 1),
    cylinder: new CylinderGeometry(1, 1, 1, 16, 1),
    sphere: new SphereGeometry(1, 16, 10),
    ring: new TorusGeometry(1, 0.14, 8, 24),
    /** Asymmetric pectoral plate. */
    plate: extruded([[-0.46, -0.28], [-0.18, -0.5], [0.42, -0.36], [0.5, 0.23], [0.26, 0.5], [-0.5, 0.39]], 0.05),
    /** Chest that flares at the shoulders and tapers to the waist. */
    chest: extruded([[-0.5, 0.5], [0.5, 0.5], [0.44, -0.05], [0.24, -0.5], [-0.24, -0.5], [-0.44, -0.05]], 0.06),
    /** Wedge for shoulder pads and fins: wide at the base, chamfered at the top. */
    wedge: extruded([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.1], [0.15, 0.5], [-0.5, 0.5]], 0.06),
    cable,
  }
  const opponent = variant === 'opponent'
  const wear = wearTexture()
  const hazard = hazardTexture()
  const materials = {
    silver: new MeshStandardMaterial({ color: opponent ? '#af7955' : '#a9b9c3', map: wear, metalness: 0.74, roughness: 0.4 }),
    slate: new MeshStandardMaterial({ color: opponent ? '#493c37' : '#415363', map: wear, metalness: 0.72, roughness: 0.46 }),
    graphite: new MeshStandardMaterial({ color: '#151f28', metalness: 0.68, roughness: 0.48 }),
    mechanism: new MeshStandardMaterial({ color: '#090f15', metalness: 0.63, roughness: 0.44 }),
    steel: new MeshStandardMaterial({ color: '#758994', metalness: 0.91, roughness: 0.25 }),
    /** Polished piston rods. */
    chrome: new MeshStandardMaterial({ color: '#d5dee4', metalness: 1, roughness: 0.12 }),
    cyan: new MeshStandardMaterial({ color: opponent ? '#ffb76b' : '#60dbe3', emissive: opponent ? '#e57c30' : '#26bfce', emissiveIntensity: 1.25, metalness: 0.35, roughness: 0.27 }),
    orange: new MeshStandardMaterial({ color: opponent ? '#d1bda1' : '#ed7b46', map: wear, metalness: 0.35, roughness: 0.41 }),
    hazard: new MeshStandardMaterial({ color: '#ffffff', map: hazard ?? null, metalness: 0.3, roughness: 0.55 }),
    rubber: new MeshStandardMaterial({ color: '#080d12', metalness: 0.12, roughness: 0.88 }),
  }
  if (!hazard) materials.hazard.color.set('#ed7b46')
  let disposed = false
  // Undamaged appearance; damage is always applied from here, so it never accumulates.
  const base = {
    silver: materials.silver.color.clone(), slate: materials.slate.color.clone(),
    silverRoughness: materials.silver.roughness, slateRoughness: materials.slate.roughness,
    emissive: materials.cyan.emissiveIntensity,
  }

  return {
    geometries,
    materials,
    base,
    dispose() {
      if (disposed) return
      disposed = true
      for (const geometry of Object.values(geometries)) geometry.dispose()
      for (const material of Object.values(materials)) material.dispose()
      wear?.dispose()
      hazard?.dispose()
    },
  }
}

/** Recolours existing materials, so changing a look or an opponent never rebuilds geometry. */
export function applyRobotAppearance({ materials, base }: RobotResources, appearance: RobotAppearance): void {
  materials.silver.color.set(appearance.plate)
  materials.slate.color.set(appearance.frame)
  base.silver.copy(materials.silver.color)
  base.slate.copy(materials.slate.color)
  materials.cyan.color.set(appearance.light)
  materials.cyan.emissive.set(appearance.emissive)
}

export function applyRobotLook(resources: RobotResources, look: RobotLook): void { applyRobotAppearance(resources, appearanceOfLook(look)) }

const SCORCH = new Color('#1d1814')

/**
 * Battle wear: plates darken and lose their polish as integrity drops, the lights stutter when critical,
 * and an overdrive special makes them blaze. `damage` and `glow` are 0–1; `flicker` multiplies the lights.
 */
export function applyRobotCondition({ materials, base }: RobotResources, damage: number, flicker: number, glow: number): void {
  const wear = Math.max(0, Math.min(1, Number.isFinite(damage) ? damage : 0)) * 0.6
  materials.silver.color.copy(base.silver).lerp(SCORCH, wear)
  materials.slate.color.copy(base.slate).lerp(SCORCH, wear * 0.8)
  materials.silver.roughness = base.silverRoughness + wear * 0.45
  materials.slate.roughness = base.slateRoughness + wear * 0.4
  const lights = Math.max(0, Number.isFinite(flicker) ? flicker : 1)
  const blaze = Math.max(0, Math.min(1, Number.isFinite(glow) ? glow : 0))
  materials.cyan.emissiveIntensity = base.emissive * lights + blaze * 4.5
}

export type RobotResources = ReturnType<typeof createRobotResources>

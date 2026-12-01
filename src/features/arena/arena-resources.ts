import { AdditiveBlending, BoxGeometry, CanvasTexture, CapsuleGeometry, Color, CylinderGeometry, DodecahedronGeometry, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, PlaneGeometry, RingGeometry, SphereGeometry, SRGBColorSpace } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { ArenaId } from '../../types/customization'
import { ARENA_THEMES } from './arena-themes'
import type { ArenaTheme } from './arena-themes'

export const TEAM_COLOR = { player: new Color('#3fd3e0'), opponent: new Color('#ff6a1a') }
export const PULSE_CAPACITY = 4

/** The brand mark (lightning bolt) from the 32 × 32 logo. */
const BOLT = 'M20 3 6 17h12l-6 12L27 13H15Z'
const DISPLAY_FONT = "'Teko', 'Arial Narrow', sans-serif"
const UI_FONT = "'Chakra Petch', 'Segoe UI', sans-serif"
const ORANGE = '#ff6a1a'

interface SignArt {
  readonly width: number
  readonly height: number
  draw(context: CanvasRenderingContext2D, theme: ArenaTheme): void
}

function bolt(context: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  context.save()
  context.translate(x - size / 2, y - size / 2)
  context.scale(size / 32, size / 32)
  context.fillStyle = color
  context.fill(new Path2D(BOLT))
  context.restore()
}

function wordmark(context: CanvasRenderingContext2D, x: number, y: number, size: number, steel: string, sync: string) {
  context.font = `600 ${size}px ${DISPLAY_FONT}`
  context.textBaseline = 'alphabetic'
  const steelWidth = context.measureText('STEEL ').width
  const total = steelWidth + context.measureText('SYNC').width
  context.textAlign = 'left'
  context.fillStyle = steel
  context.fillText('STEEL ', x - total / 2, y)
  context.fillStyle = sync
  context.fillText('SYNC', x - total / 2 + steelWidth, y)
}

/** Ring canvas with the logo in the centre circle. */
const MAT: SignArt = {
  width: 1024, height: 1024,
  draw(context, { colors }) {
    context.fillStyle = colors.mat
    context.fillRect(0, 0, 1024, 1024)
    const shade = context.createRadialGradient(512, 512, 160, 512, 512, 760)
    shade.addColorStop(0, 'rgba(0,0,0,0)')
    shade.addColorStop(1, 'rgba(0,0,0,0.42)')
    context.fillStyle = shade
    context.fillRect(0, 0, 1024, 1024)
    context.strokeStyle = colors.matLine
    context.globalAlpha = 0.55
    context.lineWidth = 6
    context.beginPath()
    context.arc(512, 512, 230, 0, Math.PI * 2)
    context.stroke()
    context.lineWidth = 3
    context.strokeRect(36, 36, 952, 952)
    context.globalAlpha = 0.9
    bolt(context, 512, 440, 150, ORANGE)
    wordmark(context, 512, 610, 118, colors.matLine, ORANGE)
    context.font = `500 30px ${UI_FONT}`
    context.textAlign = 'center'
    context.fillStyle = colors.matLine
    context.fillText('MOTION COMBAT', 512, 660)
    context.globalAlpha = 1
  },
}

/** Skirt around the ring's base, repeated along each side. */
const APRON: SignArt = {
  width: 1024, height: 96,
  draw(context, { colors }) {
    context.fillStyle = colors.apron
    context.fillRect(0, 0, 1024, 96)
    context.fillStyle = ORANGE
    context.fillRect(0, 0, 1024, 5)
    context.fillRect(0, 91, 1024, 5)
    for (const x of [256, 768]) {
      bolt(context, x - 150, 50, 46, ORANGE)
      wordmark(context, x + 18, 72, 64, '#f2efe9', ORANGE)
    }
  },
}

const BANNERS: Readonly<Record<ArenaId, SignArt>> = {
  // Painted straight onto the gym's brick wall.
  gym: {
    width: 1024, height: 512,
    draw(context) {
      context.clearRect(0, 0, 1024, 512)
      context.globalAlpha = 0.82
      context.fillStyle = '#efe6d6'
      context.font = `600 190px ${DISPLAY_FONT}`
      context.textAlign = 'center'
      context.fillText('TREINE PESADO', 512, 230)
      context.fillStyle = ORANGE
      context.font = `600 150px ${DISPLAY_FONT}`
      context.fillText('LUTE LEVE', 512, 380)
      context.fillStyle = '#efe6d6'
      context.font = `600 44px ${UI_FONT}`
      context.fillText('STEEL SYNC BOX CLUB', 512, 460)
      context.globalAlpha = 1
    },
  },
  // Big screens over the stands.
  stadium: {
    width: 1024, height: 576,
    draw(context) {
      const glow = context.createLinearGradient(0, 0, 0, 576)
      glow.addColorStop(0, '#1a0d06')
      glow.addColorStop(1, '#050608')
      context.fillStyle = glow
      context.fillRect(0, 0, 1024, 576)
      context.strokeStyle = ORANGE
      context.lineWidth = 6
      context.beginPath()
      context.moveTo(40, 80); context.lineTo(40, 40); context.lineTo(220, 40)
      context.moveTo(984, 496); context.lineTo(984, 536); context.lineTo(804, 536)
      context.stroke()
      bolt(context, 512, 200, 170, ORANGE)
      wordmark(context, 512, 400, 170, '#f4f4f4', ORANGE)
      context.font = `600 36px ${UI_FONT}`
      context.textAlign = 'center'
      context.fillStyle = '#c9ccd4'
      context.fillText('MOTION COMBAT  ·  AO VIVO', 512, 470)
      context.fillStyle = '#ff2d2d'
      context.beginPath()
      context.arc(330, 458, 10, 0, Math.PI * 2)
      context.fill()
    },
  },
  // Stencil on a container door.
  warehouse: {
    width: 512, height: 512,
    draw(context) {
      context.clearRect(0, 0, 512, 512)
      context.globalAlpha = 0.85
      context.fillStyle = ORANGE
      context.font = `600 210px ${DISPLAY_FONT}`
      context.textAlign = 'center'
      context.fillText('RINGUE', 256, 230)
      context.font = `600 260px ${DISPLAY_FONT}`
      context.fillText('07', 256, 450)
      context.globalAlpha = 1
    },
  },
}

function signTexture(art: SignArt, theme: ArenaTheme, isDisposed: () => boolean, rotation = 0): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = art.width
  canvas.height = art.height
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  // The ring's top face would show the logo upside down to the third-person camera.
  texture.center.set(0.5, 0.5)
  texture.rotation = rotation
  const paint = () => {
    const context = canvas.getContext('2d')
    if (!context || isDisposed()) return
    art.draw(context, theme)
    texture.needsUpdate = true
  }
  paint()
  // The display font loads lazily; repaint once it is ready so the signs use it.
  document.fonts?.load(`600 64px ${DISPLAY_FONT}`).then(paint, () => undefined)
  return texture
}

/** A spectator silhouette: broad torso and a head, about 1.4 m tall at scale 1. */
function spectator() {
  const body = new CapsuleGeometry(0.2, 0.55, 2, 6).scale(1.3, 1, 0.8)
  const head = new SphereGeometry(0.13, 8, 6).translate(0, 0.6, 0)
  const merged = mergeGeometries([body, head])
  body.dispose()
  head.dispose()
  return merged
}

export function createArenaResources(arena: ArenaId) {
  const theme = ARENA_THEMES[arena]
  const { colors } = theme
  let disposed = false
  const isDisposed = () => disposed
  const textures = {
    mat: signTexture(MAT, theme, isDisposed, Math.PI),
    apron: signTexture(APRON, theme, isDisposed),
    banner: signTexture(BANNERS[arena], theme, isDisposed),
  }
  const geometries = {
    box: new BoxGeometry(1, 1, 1),
    column: new CylinderGeometry(1, 1, 1, 12),
    rope: new CylinderGeometry(1, 1, 1, 8),
    shade: new CylinderGeometry(0.3, 1, 1, 16, 1, true),
    beam: new CylinderGeometry(0.12, 1, 1, 24, 1, true),
    plane: new PlaneGeometry(1, 1),
    sphere: new SphereGeometry(1, 12, 8),
    person: spectator(),
    marker: new RingGeometry(0.54, 0.57, 48),
    spark: new OctahedronGeometry(1, 0),
    smoke: new DodecahedronGeometry(1, 1),
    pulse: new RingGeometry(0.72, 1, 40),
  }
  const standard = (color: string, metalness: number, roughness: number) => new MeshStandardMaterial({ color, metalness, roughness })
  const glow = (color: string | Color) => new MeshBasicMaterial({ color, toneMapped: false })
  const materials = {
    mat: new MeshStandardMaterial({ map: textures.mat, metalness: 0, roughness: 0.86 }),
    apron: standard(colors.apron, 0.1, 0.8),
    skirt: new MeshBasicMaterial({ map: textures.apron, toneMapped: false }),
    post: standard(colors.post, 0.75, 0.35),
    rope: standard(colors.rope, 0.05, 0.6),
    ropeMiddle: standard(colors.ropeMiddle, 0.05, 0.6),
    neutralPad: standard(colors.neutralPad, 0, 0.7),
    playerPad: standard('#1f8fa0', 0, 0.6),
    opponentPad: standard('#d4521a', 0, 0.6),
    floor: standard(colors.floor, 0.1, 0.92),
    wall: standard(colors.wall, 0.15, 0.9),
    ceiling: standard(colors.ceiling, 0.3, 0.8),
    trim: standard(colors.trim, 0.7, 0.45),
    beam: standard(colors.beam, 0.75, 0.42),
    shade: new MeshStandardMaterial({ color: colors.beam, metalness: 0.6, roughness: 0.5, side: DoubleSide }),
    propA: standard(colors.propA, 0.35, 0.65),
    propB: standard(colors.propB, 0.35, 0.65),
    crowd: new MeshStandardMaterial({ color: '#ffffff', metalness: 0, roughness: 0.95 }),
    lamp: glow(colors.lamp),
    accent: glow('#ff6a1a'),
    accentCool: glow('#3fd3e0'),
    banner: new MeshBasicMaterial({ map: textures.banner, transparent: arena !== 'stadium', toneMapped: false, fog: arena !== 'stadium' }),
    spot: new MeshBasicMaterial({ color: colors.lamp, transparent: true, opacity: 0.055, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false }),
    glass: new MeshBasicMaterial({ color: '#7fa7c4', toneMapped: false }),
    playerMarker: new MeshBasicMaterial({ color: TEAM_COLOR.player, transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false }),
    opponentMarker: new MeshBasicMaterial({ color: TEAM_COLOR.opponent, transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false }),
    spark: new MeshBasicMaterial({ toneMapped: false }),
    smoke: new MeshStandardMaterial({ transparent: true, opacity: 0.42, depthWrite: false, roughness: 1, metalness: 0 }),
  }
  const pulseMaterials = Array.from({ length: PULSE_CAPACITY }, () => new MeshBasicMaterial({
    transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false,
  }))
  return {
    theme, geometries, materials, pulseMaterials,
    dispose() {
      if (disposed) return
      disposed = true
      for (const geometry of Object.values(geometries)) geometry.dispose()
      for (const material of Object.values(materials)) material.dispose()
      for (const material of pulseMaterials) material.dispose()
      for (const texture of Object.values(textures)) texture.dispose()
    },
  }
}

export type ArenaResources = ReturnType<typeof createArenaResources>

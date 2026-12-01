import type { ArenaId } from '../../types/customization'

interface ThemeLight { readonly color: string; readonly intensity: number }

/** Colours and lights only. The ring's size and the rules are the same everywhere. */
export interface ArenaTheme {
  readonly sky: string
  readonly fog: readonly [near: number, far: number]
  readonly ambient: number
  readonly hemisphere: [sky: string, ground: string, intensity: number]
  readonly key: ThemeLight
  readonly rim: ThemeLight
  readonly fill: ThemeLight
  readonly colors: Readonly<Record<
    | 'mat' | 'matLine' | 'apron' | 'post' | 'rope' | 'ropeMiddle' | 'neutralPad'
    | 'floor' | 'wall' | 'ceiling' | 'trim' | 'propA' | 'propB' | 'crowd' | 'lamp' | 'beam'
  , string>>
}

export const ARENA_THEMES: Readonly<Record<ArenaId, ArenaTheme>> = {
  // Basement boxing gym: bare concrete, brick, warm lamps hanging low over the ring.
  gym: {
    sky: '#0d0b0a', fog: [9, 24], ambient: 0.34, hemisphere: ['#f3d3ad', '#1d1714', 1.1],
    key: { color: '#ffd9a8', intensity: 3.3 }, rim: { color: '#7fa4b8', intensity: 1.2 }, fill: { color: '#ffb36b', intensity: 2.8 },
    colors: {
      mat: '#2f4a6b', matLine: '#e9e2d4', apron: '#1e2d42', post: '#1a1a1a', rope: '#e8e4dc', ropeMiddle: '#c7362c', neutralPad: '#e8e4dc',
      floor: '#3a3633', wall: '#4d2f26', ceiling: '#191716', trim: '#5c5a57', propA: '#8f2a22', propB: '#2b2b2b', crowd: '#24201d', lamp: '#ffcf8a', beam: '#2a2826',
    },
  },
  // Main event: dark bowl, packed stands, screens and a truss of spotlights.
  stadium: {
    sky: '#05070c', fog: [11, 34], ambient: 0.22, hemisphere: ['#9fb6ff', '#0c0e16', 0.95],
    key: { color: '#f4f7ff', intensity: 3.9 }, rim: { color: '#6c7cff', intensity: 2.1 }, fill: { color: '#ff9a63', intensity: 2.6 },
    colors: {
      mat: '#e9e7e2', matLine: '#151515', apron: '#111114', post: '#1b1d22', rope: '#121316', ropeMiddle: '#ff6a1a', neutralPad: '#d9dbe0',
      floor: '#0b0c10', wall: '#0f1118', ceiling: '#07080c', trim: '#272b36', propA: '#ff6a1a', propB: '#3a8cff', crowd: '#1a1c24', lamp: '#eef3ff', beam: '#1d2029',
    },
  },
  // Underground night fight: corrugated steel, containers, sodium light and moonlit windows.
  warehouse: {
    sky: '#07090b', fog: [10, 30], ambient: 0.3, hemisphere: ['#90a8b8', '#14110e', 1.05],
    key: { color: '#ffc37a', intensity: 3.5 }, rim: { color: '#7fb4d6', intensity: 1.8 }, fill: { color: '#ffa060', intensity: 2.6 },
    colors: {
      mat: '#5a5148', matLine: '#c9a46a', apron: '#2a2622', post: '#2c2f33', rope: '#b5b0a6', ropeMiddle: '#b5b0a6', neutralPad: '#8a857c',
      floor: '#1d1b19', wall: '#22272b', ceiling: '#101214', trim: '#3c4248', propA: '#27485a', propB: '#5e3123', crowd: '#121315', lamp: '#ffc070', beam: '#2a2e33',
    },
  },
}

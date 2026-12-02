import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { COMBAT_RULES } from '../../engine/combat/config'
import { CHASE_CAMERA_FOV, CHASE_HEAD_Y, chasePivot, getChaseCamera, getKnockoutCamera } from './arena-camera'

const CHEST_Y = 1.55
/** The player's upper body around its head: [sideways, down from the head, radius]. */
const BODY: readonly [number, number, number][] = [
  [0, 0, 0.35], // head
  [0.75, -0.5, 0.3], [-0.75, -0.5, 0.3], // shoulder plates
  [0.35, -0.75, 0.22], // right fist on guard
]

type Head = [number, number, number]

function view(head: Head, opponent: [number, number], aspect: number) {
  const frame = getChaseCamera(head, opponent, aspect)
  const camera = new PerspectiveCamera(CHASE_CAMERA_FOV, aspect, 0.1, 100)
  camera.position.fromArray(frame.position)
  camera.lookAt(...frame.target)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  return camera
}

/** Shortest distance from `point` to the segment between `from` and `to`. */
function clearance(from: Vector3, to: Vector3, point: Vector3): number {
  const segment = to.clone().sub(from)
  const t = Math.max(0, Math.min(1, point.clone().sub(from).dot(segment) / segment.lengthSq()))
  return from.clone().addScaledVector(segment, t).distanceTo(point)
}

// Player roots across the dodge and retreat range, opponents from the clinch to the far rope.
const ROOTS: readonly [player: [number, number], opponent: [number, number]][] = [
  [[0, COMBAT_RULES.playerStartZ], [0, COMBAT_RULES.opponentStartZ]],
  // Exchanging punches at the preferred distance.
  [[0, 0.1], [0, 0.1 + COMBAT_RULES.preferredDistance]],
  [[-COMBAT_RULES.dodgeDistance, -0.95], [0, 1.8]],
  [[COMBAT_RULES.dodgeDistance, 0.2], [0, 1.6]],
  [[0, 0.53], [0.52, 1.9]],
  [[0, -0.72], [-0.52, 0.65]],
]

// The camera hangs from the head, so it is checked with the player leaning to each side and ducking.
const PLACEMENTS: { head: Head; opponent: [number, number] }[] = ROOTS.flatMap(([[x, z], opponent]) =>
  [-0.3, 0, 0.3].flatMap((lean) => [0, -0.35].map((duck) => ({ head: [x + lean, CHASE_HEAD_Y + duck, z] as Head, opponent }))))

describe('chase camera', () => {
  it.each([0.55, 0.8, 1, 16 / 9, 21 / 9])('keeps the opponent and the player\'s head in frame at aspect %s', (aspect) => {
    for (const { head, opponent } of PLACEMENTS) {
      const camera = view(head, opponent, aspect)
      // Fists, torso and head; at close range the feet may leave the frame.
      for (const x of [-0.6, 0.6]) {
        for (const y of [0.4, 2.5]) {
          for (const z of [-0.5, 0.4]) {
            const projected = new Vector3(opponent[0] + x, y, opponent[1] + z).project(camera)
            expect(Math.abs(projected.x)).toBeLessThanOrEqual(0.95)
            expect(Math.abs(projected.y)).toBeLessThanOrEqual(0.95)
            expect(projected.z).toBeLessThan(1)
          }
        }
      }
      const projected = new Vector3(...head).project(camera)
      expect(Math.abs(projected.x)).toBeLessThan(0.92)
      expect(Math.abs(projected.y)).toBeLessThan(0.9)
    }
  })

  it('stays close to the head while looking past its head, shoulders and guard at the opponent', () => {
    for (const { head, opponent } of PLACEMENTS) {
      const camera = view(head, opponent, 16 / 9)
      expect(camera.position.distanceTo(new Vector3(...head))).toBeLessThan(2.6)
      const length = Math.hypot(opponent[0] - head[0], opponent[1] - head[2])
      const right = [-(opponent[1] - head[2]) / length, (opponent[0] - head[0]) / length]
      for (const [side, down, radius] of BODY) {
        const part = new Vector3(head[0] + right[0] * side, head[1] + down, head[2] + right[1] * side)
        for (const y of [CHASE_HEAD_Y, CHEST_Y]) expect(clearance(camera.position, new Vector3(opponent[0], y, opponent[1]), part) - radius).toBeGreaterThan(0.15)
      }
    }
  })

  it('shows the player on the left and the opponent on the right, matching the HUD', () => {
    const head: Head = [0, CHASE_HEAD_Y, COMBAT_RULES.playerStartZ]
    const camera = view(head, [0, COMBAT_RULES.opponentStartZ], 16 / 9)
    expect(new Vector3(...head).project(camera).x).toBeLessThan(new Vector3(0, CHASE_HEAD_Y, COMBAT_RULES.opponentStartZ).project(camera).x)
  })

  it('moves, ducks and turns with the head', () => {
    const standing = getChaseCamera([0, CHASE_HEAD_Y, -0.72], [0, 1.6], 16 / 9)
    expect(standing.position[2]).toBeLessThan(-0.72)
    const leaning = getChaseCamera([-0.3, CHASE_HEAD_Y, -0.72], [0, 1.6], 16 / 9)
    expect(leaning.position[0]).toBeLessThan(standing.position[0])
    const ducking = getChaseCamera([0, CHASE_HEAD_Y - 0.4, -0.72], [0, 1.6], 16 / 9)
    expect(ducking.position[1]).toBeCloseTo(standing.position[1] - 0.4)
    expect(ducking.target[1]).toBeCloseTo(standing.target[1] - 0.4)
    const turned = getChaseCamera([0, CHASE_HEAD_Y, 0], [1, 1], 16 / 9)
    expect(turned.position[0] + turned.position[2]).toBeLessThan(0)
  })

  it('backs away on narrow canvases and falls back safely on bad input', () => {
    const wide = getChaseCamera([0, CHASE_HEAD_Y, -0.72], [0, 1.6], 16 / 9)
    const narrow = getChaseCamera([0, CHASE_HEAD_Y, -0.72], [0, 1.6], 0.55)
    expect(narrow.position[2]).toBeLessThan(wide.position[2])
    expect(getChaseCamera([0, CHASE_HEAD_Y, -0.72], [0, 1.6], Number.NaN)).toEqual(wide)
    const stacked = getChaseCamera([0, CHASE_HEAD_Y, 0], [0, 0], 16 / 9)
    for (const value of [...stacked.position, ...stacked.target]) expect(Number.isFinite(value)).toBe(true)
  })
})

describe('chase pivot', () => {
  it('follows the head but never below the ring or far from the robot', () => {
    expect(chasePivot([0, -0.72], [0.2, 2.1, -0.6])).toEqual([0.2, 2.1, -0.6])
    // A knocked-out robot's head lies on the mat behind it.
    const fallen = chasePivot([0, -0.72], [0, 0.2, -2.6])
    expect(fallen[1]).toBeGreaterThanOrEqual(1.5)
    expect(Math.hypot(fallen[0], fallen[2] + 0.72)).toBeCloseTo(0.5)
    expect(chasePivot([0, 0], [Number.NaN, Number.NaN, Number.NaN])).toEqual([0, CHASE_HEAD_Y, 0])
  })
})

describe('knockout camera', () => {
  it('swings low around the fallen robot, away from the player\'s side', () => {
    const focus: [number, number, number] = [0, 0.9, 1.6]
    // Where the chase camera stands at the start: behind the player and to its right (screen right is -x here).
    const from: [number, number, number] = [-1.55, 3.41, -2.3]
    const player = [0, COMBAT_RULES.playerStartZ] as const
    const start = getKnockoutCamera(focus, from, 0)
    const end = getKnockoutCamera(focus, from, 1)
    for (const point of [start, end]) {
      expect(Math.hypot(point[0] - focus[0], point[2] - focus[2])).toBeCloseTo(3.4)
      expect(point[1]).toBeLessThan(from[1])
    }
    // Starts off the player's line of sight and keeps turning away from the player's robot.
    const distance = (point: readonly number[]) => Math.hypot(point[0] - player[0], point[2] - player[1])
    expect(Math.abs(start[0])).toBeGreaterThan(1)
    expect(distance(end)).toBeGreaterThan(distance(start))
    for (const value of getKnockoutCamera(focus, [Number.NaN, 0, Number.NaN], Number.NaN)) expect(Number.isFinite(value)).toBe(true)
  })
})

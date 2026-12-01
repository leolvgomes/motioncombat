import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { COMBAT_RULES } from '../../engine/combat/config'
import { CHASE_CAMERA_FOV, getChaseCamera } from './arena-camera'

const HEAD_Y = 2.26
const CHEST_Y = 1.55
const SHOULDER_Y = 1.85

function view(player: [number, number], opponent: [number, number], aspect: number) {
  const frame = getChaseCamera(player, opponent, aspect)
  const camera = new PerspectiveCamera(CHASE_CAMERA_FOV, aspect, 0.1, 100)
  camera.position.fromArray(frame.position)
  camera.lookAt(...frame.target)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  return { camera, frame }
}

/** Shortest distance from `point` to the segment between `from` and `to`. */
function clearance(from: Vector3, to: Vector3, point: Vector3): number {
  const segment = to.clone().sub(from)
  const t = Math.max(0, Math.min(1, point.clone().sub(from).dot(segment) / segment.lengthSq()))
  return from.clone().addScaledVector(segment, t).distanceTo(point)
}

// Player roots across the dodge and retreat range, opponents from the clinch to the far rope.
const PLACEMENTS: readonly [player: [number, number], opponent: [number, number]][] = [
  [[0, COMBAT_RULES.playerStartZ], [0, COMBAT_RULES.opponentStartZ]],
  // Exchanging punches at the preferred distance.
  [[0, 0.1], [0, 0.1 + COMBAT_RULES.preferredDistance]],
  [[-COMBAT_RULES.dodgeDistance, -0.95], [0, 1.8]],
  [[COMBAT_RULES.dodgeDistance, 0.2], [0, 1.6]],
  [[0, 0.53], [0.52, 1.9]],
  [[0, -0.72], [-0.52, 0.65]],
]

describe('chase camera', () => {
  it.each([0.55, 0.8, 1, 16 / 9, 21 / 9])('keeps the whole opponent and the player\'s head in frame at aspect %s', (aspect) => {
    for (const [player, opponent] of PLACEMENTS) {
      const { camera } = view(player, opponent, aspect)
      for (const x of [-0.7, 0.7]) {
        for (const y of [0, 2.5]) {
          for (const z of [-0.6, 0.4]) {
            const projected = new Vector3(opponent[0] + x, y, opponent[1] + z).project(camera)
            expect(Math.abs(projected.x)).toBeLessThanOrEqual(0.95)
            expect(Math.abs(projected.y)).toBeLessThanOrEqual(0.95)
            expect(projected.z).toBeLessThan(1)
          }
        }
      }
      const head = new Vector3(player[0], HEAD_Y, player[1]).project(camera)
      expect(Math.abs(head.x)).toBeLessThan(0.9)
      expect(Math.abs(head.y)).toBeLessThan(0.9)
    }
  })

  it('looks past the player\'s head and shoulders at the opponent\'s head and chest', () => {
    for (const [player, opponent] of PLACEMENTS) {
      const { camera } = view(player, opponent, 16 / 9)
      // Head and upper back (with shoulder plates) of the player's robot.
      const body = [new Vector3(player[0], HEAD_Y, player[1]), new Vector3(player[0], SHOULDER_Y, player[1])]
      for (const y of [HEAD_Y, CHEST_Y]) {
        for (const part of body) expect(clearance(camera.position, new Vector3(opponent[0], y, opponent[1]), part)).toBeGreaterThan(0.5)
      }
    }
  })

  it('shows the player on the left and the opponent on the right, matching the HUD', () => {
    const { camera } = view([0, COMBAT_RULES.playerStartZ], [0, COMBAT_RULES.opponentStartZ], 16 / 9)
    expect(new Vector3(0, HEAD_Y, COMBAT_RULES.playerStartZ).project(camera).x).toBeLessThan(new Vector3(0, HEAD_Y, COMBAT_RULES.opponentStartZ).project(camera).x)
  })

  it('stays behind the player and turns with the line between the fighters', () => {
    const straight = getChaseCamera([0, -0.72], [0, 1.6], 16 / 9)
    expect(straight.position[2]).toBeLessThan(-0.72)
    const turned = getChaseCamera([0, 0], [1, 1], 16 / 9)
    expect(turned.position[0] + turned.position[2]).toBeLessThan(0)
  })

  it('backs away on narrow canvases and falls back safely on bad input', () => {
    const wide = getChaseCamera([0, -0.72], [0, 1.6], 16 / 9)
    const narrow = getChaseCamera([0, -0.72], [0, 1.6], 0.55)
    expect(narrow.position[2]).toBeLessThan(wide.position[2])
    expect(getChaseCamera([0, -0.72], [0, 1.6], Number.NaN)).toEqual(wide)
    const stacked = getChaseCamera([0, 0], [0, 0], 16 / 9)
    for (const value of [...stacked.position, ...stacked.target]) expect(Number.isFinite(value)).toBe(true)
  })
})

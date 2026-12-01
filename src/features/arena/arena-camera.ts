export const ARENA_CAMERA_TARGET = [0, 1.15, 0.6] as const
export const ARENA_CAMERA_FOV = 38

/** `chase` follows the player's robot from behind; `broadcast` is the fixed side view of earlier phases. */
export type CameraView = 'chase' | 'broadcast'
export const CAMERA_VIEWS: readonly CameraView[] = ['chase', 'broadcast']

/** Fixed oblique direction; only the viewing distance changes with canvas aspect. */
export function getArenaCameraPosition(aspect: number): readonly [number, number, number] {
  const safeAspect = safe(aspect)
  const direction = [-7.4, 3.7, 5.1] as const
  const length = Math.hypot(...direction)
  const back = direction.map((value) => value / length)
  const horizontal = Math.hypot(back[0], back[2])
  const right = [back[2] / horizontal, 0, -back[0] / horizontal] as const
  const up = [back[1] * right[2], back[2] * right[0] - back[0] * right[2], -back[1] * right[0]] as const
  const tangent = Math.tan(ARENA_CAMERA_FOV * Math.PI / 360)
  let distance = length

  // Both fighter roots and their full articulated punch/victory envelope.
  for (const x of [-1.75, 1.75]) {
    for (const y of [-0.3, 3.2]) {
      for (const z of [-2.05, 3.25]) {
        const relativeY = y - ARENA_CAMERA_TARGET[1]
        const relativeZ = z - ARENA_CAMERA_TARGET[2]
        const viewX = x * right[0] + relativeY * right[1] + relativeZ * right[2]
        const viewY = x * up[0] + relativeY * up[1] + relativeZ * up[2]
        const depth = x * back[0] + relativeY * back[1] + relativeZ * back[2]
        distance = Math.max(distance, depth + Math.max(
          Math.abs(viewX) / (tangent * safeAspect * 0.9),
          Math.abs(viewY) / (tangent * 0.9),
          0.1,
        ))
      }
    }
  }
  return [back[0] * distance, ARENA_CAMERA_TARGET[1] + back[1] * distance, ARENA_CAMERA_TARGET[2] + back[2] * distance]
}

function safe(aspect: number): number {
  return Number.isFinite(aspect) && aspect > 0 ? Math.max(aspect, Number.EPSILON) : 16 / 9
}

export const CHASE_CAMERA_FOV = 46
/** Behind the player, above its head and over its right shoulder, so the opponent stays in sight. */
const CHASE = Object.freeze({ back: 2.8, height: 3.7, shoulder: 1.8, lookY: 1.3, lookAt: 0.7, aimRight: 0.35 })

export interface ChaseFrame {
  readonly position: readonly [number, number, number]
  readonly target: readonly [number, number, number]
}

/**
 * Third-person view for the given fighter roots (x, z on the floor). On a canvas narrower than 4:3 the
 * camera backs away along the same line, so the opponent's reach stays inside the frame.
 */
export function getChaseCamera(player: readonly [number, number], opponent: readonly [number, number], aspect: number): ChaseFrame {
  let forwardX = opponent[0] - player[0]
  let forwardZ = opponent[1] - player[1]
  const length = Math.hypot(forwardX, forwardZ)
  if (!Number.isFinite(length) || length < 1e-6) { forwardX = 0; forwardZ = 1 } else { forwardX /= length; forwardZ /= length }
  // Screen right when looking along the forward direction.
  const rightX = -forwardZ
  const rightZ = forwardX
  const narrow = Math.max(0, 4 / 3 - safe(aspect))
  const back = CHASE.back + narrow * 2.2
  const height = CHASE.height + narrow * 0.9
  const reach = Number.isFinite(length) ? length : 0
  return {
    position: [player[0] - forwardX * back + rightX * CHASE.shoulder, height, player[1] - forwardZ * back + rightZ * CHASE.shoulder],
    target: [player[0] + forwardX * reach * CHASE.lookAt + rightX * CHASE.aimRight, CHASE.lookY, player[1] + forwardZ * reach * CHASE.lookAt + rightZ * CHASE.aimRight],
  }
}

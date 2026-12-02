export const CHASE_CAMERA_FOV = 55
/** Head height of a standing robot, used before the first frame and by the tests. */
export const CHASE_HEAD_Y = 2.26

/**
 * Close over-the-shoulder view, measured from the player's head: above it, a little behind and to the
 * right, so the opponent's head and chest stay clear of the player's head, shoulder plates and guard.
 */
const CHASE = Object.freeze({ back: 1.6, rise: 1.15, shoulder: 1.55, lookAt: 0.6, aimRight: 0, drop: 0.6, narrowBack: 3, narrowRise: 0.8 })
/** The pivot follows the head, within limits, so a fall or a tracking glitch never drags the camera through the floor. */
const PIVOT = Object.freeze({ minY: 1.5, maxY: 2.6, maxLean: 0.5 })

export interface ChaseFrame {
  readonly position: readonly [number, number, number]
  readonly target: readonly [number, number, number]
}

function finite(value: number, fallback: number): number { return Number.isFinite(value) ? value : fallback }

/** The point the camera hangs from: the player's head, kept above the ring and within reach of the robot's root. */
export function chasePivot(root: readonly [number, number], head: readonly [number, number, number]): [number, number, number] {
  const rootX = finite(root[0], 0)
  const rootZ = finite(root[1], 0)
  let leanX = finite(head[0], rootX) - rootX
  let leanZ = finite(head[2], rootZ) - rootZ
  const lean = Math.hypot(leanX, leanZ)
  if (lean > PIVOT.maxLean) { leanX *= PIVOT.maxLean / lean; leanZ *= PIVOT.maxLean / lean }
  return [rootX + leanX, Math.max(PIVOT.minY, Math.min(PIVOT.maxY, finite(head[1], CHASE_HEAD_Y))), rootZ + leanZ]
}

/**
 * Third-person view hung from `pivot` (the player's head) and turned toward the opponent's root (x, z),
 * so the camera moves, ducks and swings with the robot. On a canvas narrower than 4:3 it backs away
 * along the same line, keeping the opponent's reach inside the frame.
 */
export function getChaseCamera(pivot: readonly [number, number, number], opponent: readonly [number, number], aspect: number): ChaseFrame {
  const [x, y, z] = pivot
  let forwardX = opponent[0] - x
  let forwardZ = opponent[1] - z
  const length = Math.hypot(forwardX, forwardZ)
  const valid = Number.isFinite(length) && length > 1e-6
  if (valid) { forwardX /= length; forwardZ /= length } else { forwardX = 0; forwardZ = 1 }
  // Screen right when looking along the forward direction.
  const rightX = -forwardZ
  const rightZ = forwardX
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9
  const narrow = Math.max(0, 4 / 3 - safeAspect)
  const back = CHASE.back + narrow * CHASE.narrowBack
  const reach = valid ? length * CHASE.lookAt : 0
  return {
    position: [x - forwardX * back + rightX * CHASE.shoulder, y + CHASE.rise + narrow * CHASE.narrowRise, z - forwardZ * back + rightZ * CHASE.shoulder],
    target: [x + forwardX * reach + rightX * CHASE.aimRight, y - CHASE.drop, z + forwardZ * reach + rightZ * CHASE.aimRight],
  }
}

/** Distance from the fallen robot during the knockout shot. */
const KNOCKOUT_ORBIT = 3.4

/**
 * Knockout shot: a low camera that swings around the fallen robot. `sweep` (0–1) is the cinematic's
 * progress; `from` is where the chase camera was, so the orbit starts on the player's side of the ring.
 */
export function getKnockoutCamera(focus: readonly [number, number, number], from: readonly [number, number, number], sweep: number): readonly [number, number, number] {
  const [x, y, z] = focus
  const start = Math.atan2(finite(from[0] - x, 0), finite(from[2] - z, -1))
  // Begins already off the player's line of sight, then keeps turning toward the right.
  const angle = start + 0.75 + 0.5 * Math.max(0, Math.min(1, finite(sweep, 0)))
  return [x + Math.sin(angle) * KNOCKOUT_ORBIT, y + 0.8, z + Math.cos(angle) * KNOCKOUT_ORBIT]
}

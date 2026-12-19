// Top-down car on swirly wheels. Arcade model: the car drives itself towards a
// cruising speed along its heading, steering turns the heading, and the
// sideways part of the velocity bleeds away only slowly (casters grip little),
// so the tail slides out: a drift. Same 2D frame as track.ts.

export interface Car {
  x: number
  y: number
  /** Heading, radians counter-clockwise from +x. */
  heading: number
  vx: number
  vy: number
}

export interface CarParams {
  /** Cruising speed, cm/s. */
  readonly speed: number
  /** Forward acceleration towards the cruising speed, cm/s². */
  readonly accel: number
  /** Turn rate at full steer and full speed, rad/s. */
  readonly yaw: number
  /** How fast sideways sliding dies out, 1/s. Low = long drifts. */
  readonly grip: number
  /** Extra forward slowdown while sliding, per unit of sideways speed, 1/s. */
  readonly scrub: number
}

export const SWIRLY: CarParams = { speed: 210, accel: 320, yaw: 2.6, grip: 4.2, scrub: 0.35 }

export const speedOf = (c: Car): number => Math.hypot(c.vx, c.vy)

/** Signed angle from the heading to the direction of travel (positive: sliding to the left). */
export function slipAngle(c: Car): number {
  if (speedOf(c) < 1e-6) return 0
  const fx = Math.cos(c.heading)
  const fy = Math.sin(c.heading)
  const forward = c.vx * fx + c.vy * fy
  const left = -c.vx * fy + c.vy * fx
  return Math.atan2(left, forward)
}

/**
 * Advance the car by dt. `steer` is -1 (right) .. 1 (left); `throttle` 0..1
 * scales the cruising speed (0 coasts to a stop).
 */
export function stepCar(c: Car, dt: number, steer: number, p: CarParams = SWIRLY, throttle = 1): void {
  const fx = Math.cos(c.heading)
  const fy = Math.sin(c.heading)
  let forward = c.vx * fx + c.vy * fy
  let side = -c.vx * fy + c.vy * fx

  // Steering bites in with speed, so a standing car doesn't spin on the spot.
  const bite = Math.min(1, Math.abs(forward) / (0.5 * p.speed))
  c.heading += steer * p.yaw * bite * dt

  const target = p.speed * throttle
  const diff = target - forward
  const dv = Math.min(Math.abs(diff), (throttle > 0 ? p.accel : p.accel * 0.8) * dt)
  forward += Math.sign(diff) * dv
  forward -= Math.abs(side) * p.scrub * dt * Math.sign(forward)
  side *= Math.exp(-p.grip * (throttle > 0 ? 1 : 2.5) * dt)

  // Rebuild the velocity in the old frame: the heading turned underneath it,
  // which is what makes the slide.
  c.vx = forward * fx - side * fy
  c.vy = forward * fy + side * fx
  c.x += c.vx * dt
  c.y += c.vy * dt
}

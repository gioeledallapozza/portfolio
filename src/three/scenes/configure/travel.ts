// src/three/scenes/configure/travel.ts
import { MathUtils, Spherical, Vector3, type Sphere } from 'three/webgpu'
import { engineView, FOV, FRONT } from '../../../configure/product3d'
import { shown } from '../../../loader/loader'

// Where the ring's particles are drawn and seen from (F-10, F-11): Home's box and a turning pose,
// then a window and a pose that slide with the scroll to Configure's box and the engine's camera.

// Home's pose (F-10): the camera looks down on the ring and turns around it, so the ring seems to
// turn on a turntable. Angles in degrees, times in seconds.
const HOME_POSE = {
  tilt: 20, // how far above the ring's plane the camera looks from
  start: 45, // around the vertical, from face-on: a three-quarter view, kept under reduced motion
  smooth: true, // true = a steady turn, false = hard steps of `step`, still for `hold` in between
  lap: 24, // smooth: one full turn
  step: 90, // steps: each turn, from one three-quarter view to the next
  turn: 0.6, // steps: length of each turn
  hold: 3, // steps: stillness between two turns
  margin: 1.1, // the ring's bounding sphere, this much larger, just fits the box: room for breath and cursor
}

// The travel to Configure (F-11).
const TRAVEL = {
  open: 0.2, // how far assembly drops halfway: the ring loosens in flight and closes on arrival
  settle: 0.6, // seconds from the provisional pose to ready's, once it arrives
}

export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

// Development only: `?travel` shows the travel's and the reveal's values in a corner.
export const meter =
  import.meta.env.DEV && new URLSearchParams(window.location.search).has('travel')
    ? document.body.appendChild(document.createElement('output'))
    : null
if (meter)
  meter.style.cssText =
    'position: fixed; left: 1rem; bottom: 1rem; z-index: 20; padding: 0.25rem 0.5rem; pointer-events: none; ' +
    'background: var(--color-bg); color: var(--color-accent); font: 12px var(--font-body);'

// A camera that orbits its target; the orbit's angles are three's: phi from +Y, theta around it from +Z.
interface Pose {
  target: Vector3
  orbit: Spherical
  fov: number
}

const newPose = (): Pose => ({ target: new Vector3(), orbit: new Spherical(), fov: FOV })
const home = newPose()
const provisional = newPose()
const ready = newPose()
const destination = newPose()
const current = newPose()
const front = new Spherical().setFromVector3(new Vector3(...FRONT))
const box = { left: 0, top: 0, width: 0, height: 0 }
const eye = new Vector3()

// The turn starts as the loader leaves, so the first sight is always the three-quarter view; its
// clock runs only while the particles are in Home.
let turning = false
void shown.then(() => (turning = true))
let turnTime = 0
let readySince: number | undefined

const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)

// Degrees around the vertical after `time` seconds: a steady turn, or still for `hold` then a
// cubic in-out turn of `step`.
function turntable(time: number) {
  const { start, smooth, lap, step, turn, hold } = HOME_POSE
  if (smooth) return start + (360 * time) / lap
  const cycle = hold + turn
  const turns = Math.floor(time / cycle)
  return start + step * (turns + inOut(MathUtils.clamp((time - turns * cycle - hold) / turn, 0, 1)))
}

// The engine's lens, from just far enough for the bounding sphere to touch the box's narrower side:
// no engine formula to chase.
function fit(rect: DOMRect, bounds: Sphere) {
  const half = MathUtils.degToRad(FOV) / 2
  const narrower = Math.min(half, Math.atan((Math.tan(half) * rect.width) / rect.height))
  return (bounds.radius * HOME_POSE.margin) / Math.sin(narrower)
}

// `from` → `to` by `k` into `out`; around the vertical by the shorter way.
function blend(from: Pose, to: Pose, k: number, out: Pose) {
  const turn =
    MathUtils.euclideanModulo(to.orbit.theta - from.orbit.theta + Math.PI, 2 * Math.PI) - Math.PI
  out.target.lerpVectors(from.target, to.target, k)
  out.orbit.set(
    MathUtils.lerp(from.orbit.radius, to.orbit.radius, k),
    MathUtils.lerp(from.orbit.phi, to.orbit.phi, k),
    from.orbit.theta + turn * k,
  )
  out.fov = MathUtils.lerp(from.fov, to.fov, k)
}

// This frame's box (viewport CSS pixels), pose and commands; null without the two boxes. Called
// every frame, even off screen, since the turn's clock lives here. `pin` holds the particles at
// the end of the travel, from 0 (the scroll's place) to 1 (Configure's box), while the real ring shows.
export function travel(bounds: Sphere, delta: number, pin: number) {
  const from = document.querySelector('[data-particles="home"]')?.getBoundingClientRect()
  const to = document.querySelector('[data-particles="configure"]')?.getBoundingClientRect()
  if (!from || !to) return null
  const still = reducedMotion.matches

  // 0 at the top of the page, 1 once Configure's box is all in view, so the nav's link always lands
  // on 1. clientHeight, unlike innerHeight, stays put as a phone's address bar comes and goes.
  // Whole pixels: the scroll stops on one, and a fraction left would keep t just short of 1.
  const end = Math.floor(to.bottom + window.scrollY - document.documentElement.clientHeight)
  const t = end > 0 ? MathUtils.clamp(window.scrollY / end, 0, 1) : 1
  const eased = MathUtils.smoothstep(MathUtils.lerp(t, 1, pin), 0, 1)

  // The turn stops as the travel starts: the shorter way to the front then stays the same while the
  // scroll rests halfway, and back in Home the turn resumes from where it stopped.
  if (turning && t === 0 && !still) turnTime += delta
  home.target.copy(bounds.center)
  home.orbit.set(
    fit(from, bounds),
    MathUtils.degToRad(90 - HOME_POSE.tilt),
    MathUtils.degToRad(turntable(turnTime)),
  )
  // Before `ready`, the engine's view with Home's distance on Configure's box; its target is the origin.
  provisional.target.set(0, 0, 0)
  provisional.orbit.set(fit(to, bounds), front.phi, front.theta)

  // Once `ready` is in, the destination eases to its exact camera, even if the particles have landed.
  const camera = engineView('#configure')?.camera
  let settled = 0
  if (camera) {
    readySince ??= performance.now()
    ready.target.fromArray(camera.target)
    ready.orbit.setFromVector3(eye.fromArray(camera.position).sub(ready.target))
    ready.fov = camera.fov
    const k = (performance.now() - readySince) / 1000 / TRAVEL.settle
    settled = still ? 1 : inOut(MathUtils.clamp(k, 0, 1))
  }
  blend(provisional, camera ? ready : provisional, settled, destination)

  // Under reduced motion no flight: Home's ring fades out over the first half and Configure's fades
  // in over the second, each in its own box and pose.
  const k = still ? Number(eased >= 0.5) : eased
  blend(home, destination, k, current)
  box.left = MathUtils.lerp(from.left, to.left, k)
  box.top = MathUtils.lerp(from.top, to.top, k)
  box.width = MathUtils.lerp(from.width, to.width, k)
  box.height = MathUtils.lerp(from.height, to.height, k)

  if (meter) meter.textContent = `travel ${t.toFixed(3)} · ready ${camera ? '✓' : '…'}`
  return {
    t,
    // ready is in and the pose has settled on it: the reveal may start.
    ready: settled === 1,
    box,
    pose: current,
    // Exactly 1 at both ends, with a flat start and arrival.
    assembly: 1 - TRAVEL.open * 4 * eased * (1 - eased),
    fade: still ? Math.abs(1 - 2 * eased) : 1,
  }
}

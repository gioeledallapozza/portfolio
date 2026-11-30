// src/three/tsl/noise.ts
import { cbrt, cos, float, floor, hash, sin, sqrt, TWO_PI, vec2, vec3 } from 'three/tsl'
import type { Node } from 'three/webgpu'

// Random values for grain, digital glitches and particles. Pure TSL blocks: same input, same output.
// Seeds stay small: hash() works on floats, which lose whole numbers past 2^24 and would give
// neighbouring cells the same value (visible as streaks).

const TICKS = 61 // time steps before the pattern repeats; prime, so it never lines up with a row

// A random value in [0, 1) for each integer cell of a 2D grid (cells must be ≥ 0).
export function hash21(cell: Node<'vec2'>) {
  return hash(cell.x.add(hash(cell.y).mul(1e6)))
}

// The current time step, `rate` per second, wrapping after TICKS.
function tick(time: Node<'float'>, rate: number) {
  return floor(time.mul(rate)).mod(TICKS)
}

// Fine film grain in [-0.5, 0.5): a new value per screen pixel, changing `rate` times a second.
// The mean of two random values: most pixels stay near 0, few stand out as dots.
export function grain(pixel: Node<'vec2'>, time: Node<'float'>, rate = 24) {
  const step = tick(time, rate)
  const cell = floor(pixel).add(vec2(step.mul(53), step.mul(97)))
  return hash21(cell)
    .add(hash21(cell.add(vec2(7919, 0))))
    .mul(0.5)
    .sub(0.5)
}

// A random value per block of a `cells` grid over the uv square, redrawn `rate` times a second
// (rate 0: blocks that never change).
export function blockNoise(uv: Node<'vec2'>, cells: Node<'vec2'>, time: Node<'float'>, rate = 0) {
  const step = tick(time, rate)
  return hash21(floor(uv.mul(cells)).add(vec2(step.mul(31), step.mul(17))))
}

// hash() truncates its seed to an integer, so independent random values of the same seed (a
// particle's index) come from streams SEEDS apart. Seeds stay below SEEDS and streams below 256,
// which keeps every sum under 2^24.
const SEEDS = 65536

// The random value in [0, 1) of a seed in one stream.
export function random(seed: Node<'float'>, stream: number) {
  return hash(seed.add(stream * SEEDS))
}

// A random point inside the unit ball, from streams `stream` to `stream + 2`. The cube root of
// the radius spreads the points evenly through the volume instead of crowding the centre.
export function inBall(seed: Node<'float'>, stream: number) {
  const z = random(seed, stream).mul(2).sub(1)
  const angle = random(seed, stream + 1).mul(TWO_PI)
  const ring = sqrt(float(1).sub(z.mul(z)))
  return vec3(ring.mul(cos(angle)), ring.mul(sin(angle)), z).mul(cbrt(random(seed, stream + 2)))
}

// Three random values of a seed, from streams `stream` to `stream + 2`.
function random3(seed: Node<'float'>, stream: number) {
  return vec3(random(seed, stream), random(seed, stream + 1), random(seed, stream + 2))
}

// A smooth wander inside [-1, 1]³, from streams `stream` to `stream + 5`: on each axis two sines
// at their own random rate and phase, so no path visibly repeats or moves in step with another.
// One unit of time is about one slow sway.
export function wander(seed: Node<'float'>, time: Node<'float'>, stream: number) {
  const phase = random3(seed, stream).mul(TWO_PI)
  const rate = random3(seed, stream + 3)
    .mul(0.5)
    .add(0.75)
  const slow = sin(time.mul(rate).add(phase))
  const fast = sin(time.mul(rate.mul(2.3)).add(phase.yzx))
  return slow.mul(0.7).add(fast.mul(0.3))
}

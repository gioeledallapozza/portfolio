// src/three/materials/particles/particlesMaterial.ts
import {
  abs,
  dot,
  float,
  floor,
  Fn,
  instancedArray,
  instanceIndex,
  int,
  length,
  max,
  min,
  mix,
  modelViewMatrix,
  normalize,
  PI,
  rotate,
  select,
  sin,
  smoothstep,
  step,
  uniform,
  uniformArray,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { Matrix4, PointsNodeMaterial, Vector2, Vector3, type Node, type Sphere } from 'three/webgpu'
import { token } from '../../tsl/color'
import { inBall, random, wander } from '../../tsl/noise'
import { springStep } from '../../tsl/spring'

// The ring's particles (F-10, F-11): a compute pass places each point every frame, from a loose
// cloud to the ring as `assembly` goes 0 → 1, plus a spring offset the cursor pushes; the material draws them.

// The only commands from outside. Scroll (S-10e) and the reveal (S-10f) move them, the test page has sliders.
export const assembly = uniform(1) // 0 = a loose cloud, 1 = every point exactly where it was sampled
export const breathing = uniform(1) // 0 stills the breath, so assembly 1 is the exact ring
export const reveal = uniform(0) // 0 = the particles alone, 1 = gone, the real ring in their place

// Shared tuning, grouped like the Inspector's folders. Pixels are CSS pixels at the ring's depth.
export const particleTuning = {
  path: {
    spread: uniform(0.5), // share of the assembly over which the points set off one after another
    vortex: uniform(2.5), // radians the cloud is turned around the ring's axis, unwound on arrival
    cloud: uniform(2), // radius of the cloud, in radii of the ring's bounding sphere
    drift: uniform(0.25), // how far a loose point wanders from its place, in the same radii
    speed: uniform(0.35), // how fast it wanders
  },
  breath: {
    amount: uniform(2.5), // pixels
    speed: uniform(0.9),
  },
  cursor: {
    radius: uniform(70), // pixels: the hole the cursor opens
    open: uniform(1), // 0 = no hole, 1 = every point inside it pushed to its edge
    stiffness: uniform(120), // pull of each point's spring
    damping: uniform(12), // brake: low values make the points bounce back past their place
  },
  look: {
    size: uniform(3), // pixels
    shape: uniform(0), // 0 = soft round dots, 1 = sharp squares like pixels
    depth: uniform(0.5), // how much nearer points grow and brighten, to read the ring's volume
    opacity: uniform(1),
  },
  reveal: {
    tighten: uniform(0.04), // share of the radius the ring pulls in at the middle of the charge
    glow: uniform(0.6), // how much bigger and brighter the charged points get
    blast: uniform(0.6), // how far an exploding point flies, in radii of the bounding sphere
    split: uniform(3), // pixels between the colour channels of an exploding point at its peak
    fringe: uniform(0.4), // split of the covered points in a row next to an open one
  },
}

// Set by RingPoints every frame; one set of particles at a time.
export const frameInput = {
  time: uniform(0), // seconds
  dt: uniform(0), // seconds since the last frame
  motion: uniform(1), // 0 under reduced motion: no breath, no cursor, assembly held at 1, no bands
  pixel: uniform(0), // metres per CSS pixel at the ring's depth
  cursor: uniform(0), // 1 while a mouse is over the page or a finger is down
  rayOrigin: uniform(new Vector3()), // the cursor as a ray of the particles' camera
  rayDirection: uniform(new Vector3()),
  fade: uniform(1), // 1 = fully drawn; under reduced motion the travel dissolves through 0 instead
  viewProjection: uniform(new Matrix4()), // the particles' camera, as drawn in the canvas
  rows: uniform(new Vector2()), // turns a point's NDC y into its depth in the box: y * x + y, 0 at the top
  lag: uniform(0), // how far the box may have moved since this frame read it, in box heights
}

// The reveal's timeline, from reveal.ts: when each row of the box opens, as a share of the bands'
// time, the share of the value taken by the charge, and the share over which the rows open.
export interface RevealBands {
  starts: number[]
  charge: number
  spread: number
}

// The most rows a frame of scroll can shift the box by, for the reveal; beyond it, a seam may show.
const LAG_ROWS = 3

// The random streams of each point (see noise.ts): its start, place in the cloud, drift, breath and blast.
const STREAM = { start: 0, place: 1, drift: 4, breath: 10, blast: 16 }

// `ring`: the sampled points, xyz after xyz; `bounds`: their bounding sphere. The band lies in the
// export's XY plane, so its axis is Z.
export function createParticles(ring: Float32Array, bounds: Sphere, bands: RevealBands) {
  const count = ring.length / 3
  const ringPoints = instancedArray(ring, 'vec3')
  const offsets = instancedArray(count, 'vec3') // the spring's displacement from the goal
  const velocities = instancedArray(count, 'vec3')
  const positions = instancedArray(count, 'vec3') // what the material draws
  const center = vec3(bounds.center.x, bounds.center.y, bounds.center.z)
  const radius = float(bounds.radius)
  const { path, breath, cursor } = particleTuning
  const { tighten, glow, blast, split, fringe } = particleTuning.reveal
  const { time, dt, motion, pixel } = frameInput

  // The same timeline as the element's clip-path, so a point explodes as its row opens.
  const rows = bands.starts.length
  const starts = uniformArray(bands.starts, 'float')
  // The typings lose the element's type: it is the float the row opens at.
  const opening = (row: Node<'float'>) => starts.element(int(row)) as unknown as Node<'float'>
  const charge = reveal.div(bands.charge).clamp(0, 1) // 0 → 1 while no row is open yet
  const bandTime = reveal
    .sub(bands.charge)
    .div(1 - bands.charge)
    .clamp(0, 1)

  const update = Fn(() => {
    const seed = float(instanceIndex)
    // Breath and cursor fade out over the charge, so the points sit on the exact ring as rows open.
    const calm = charge.oneMinus()

    // Each point sets off at its own random moment and arrives on its own: progress 0 → 1.
    const held = mix(1, assembly, motion)
    const start = random(seed, STREAM.start).mul(path.spread)
    const progress = smoothstep(0, 1, held.sub(start).div(float(1).sub(path.spread)))

    // From its place in the cloud to its place on the ring, turned around the axis less and less;
    // during the charge the whole ring pulls in and lets go, back on the exact ring at its end.
    const loose = inBall(seed, STREAM.place)
      .mul(radius.mul(path.cloud))
      .add(wander(seed, time.mul(path.speed), STREAM.drift).mul(radius.mul(path.drift)))
      .add(center)
    const fromCenter = mix(loose, ringPoints.element(instanceIndex), progress).sub(center)
    const turned = vec3(
      rotate(fromCenter.xy, float(1).sub(progress).mul(path.vortex)),
      fromCenter.z,
    ).mul(float(1).sub(tighten.mul(sin(charge.mul(PI))).mul(motion)))
    const sway = wander(seed, time.mul(breath.speed), STREAM.breath)
    const goal = center
      .add(turned)
      .add(sway.mul(breath.amount.mul(pixel).mul(breathing).mul(motion).mul(calm)))
      .toVar()

    // The cursor's ray, and the shortest way from it to the goal.
    const toGoal = goal.sub(frameInput.rayOrigin)
    const aside = toGoal.sub(frameInput.rayDirection.mul(dot(toGoal, frameInput.rayDirection)))
    const reach = cursor.radius.mul(pixel)
    const inside = reach.sub(length(aside)).max(0)
    // A tiny random nudge gives a direction to a point right on the ray.
    const outward = normalize(aside.add(inBall(seed, STREAM.place).mul(reach.mul(0.001))))
    const push = outward.mul(inside.mul(cursor.open).mul(frameInput.cursor).mul(motion).mul(calm))

    // Each point's own spring chases the push and settles back to 0 once the cursor leaves.
    const offset = offsets.element(instanceIndex)
    const velocity = velocities.element(instanceIndex)
    const next = springStep(offset, velocity, push, cursor.stiffness, cursor.damping, dt)
    offset.assign(next.value)
    velocity.assign(next.velocity)
    positions.element(instanceIndex).assign(goal.add(next.value.mul(calm)))
  })().compute(count)

  const { size, shape, depth, opacity } = particleTuning.look
  const point = positions.toAttribute()
  const viewDepth = (p: Node<'vec3'>) => modelViewMatrix.mul(vec4(p, 1)).z.negate()
  // 1 for the nearest side of the ring, 0 for the farthest.
  const near = varying(
    viewDepth(center).sub(viewDepth(point)).div(radius).clamp(-1, 1).mul(0.5).add(0.5),
  )
  // The rows, in the vertex stage: the burst has no state, so it needs no buffer of its own (the
  // WebGL2 backend's transform feedback takes only four). The point's row in the box, through the
  // same camera that draws it.
  const projected = frameInput.viewProjection.mul(vec4(point, 1))
  const down = projected.y.div(projected.w).mul(frameInput.rows.x).add(frameInput.rows.y)
  const row = floor(down.mul(rows)).clamp(0, rows - 1)
  // While the page scrolls this frame shows the box where it was a frame ago (see the debt): the
  // point's row in the clip-path may be any within `lag`. It explodes only once all of them are
  // open, so a covered row never shows a hole; while some are, it blurs, so no sharp seam.
  const lag = frameInput.lag.min(LAG_ROWS / rows)
  const first = floor(down.sub(lag).mul(rows))
  const last = floor(down.add(lag).mul(rows))
  let latest: Node<'float'> = float(0)
  let earliest: Node<'float'> = float(1) // one row wider: a row next to an open one blurs too
  for (let k = -LAG_ROWS - 1; k <= LAG_ROWS + 1; k++) {
    const other = row.add(k)
    const at = opening(other.clamp(0, rows - 1))
    const within = other.greaterThanEqual(first).and(other.lessThanEqual(last))
    const beside = other.greaterThanEqual(first.sub(1)).and(other.lessThanEqual(last.add(1)))
    latest = max(latest, select(within, at, float(0)))
    earliest = min(earliest, select(beside, at, float(1)))
  }
  // 0 → 1 from the moment its last row opens.
  const burst = bandTime
    .sub(latest)
    .div(1 - bands.spread)
    .clamp(0, 1)
  const thrown = float(1).sub(burst).pow(3).oneMinus() // fast out, then slower
  const away = normalize(point.sub(center)).add(inBall(float(instanceIndex), STREAM.blast).mul(0.7))
  const blown = away.mul(radius.mul(blast).mul(thrown).mul(frameInput.motion))
  const edge = select(
    bandTime.greaterThan(earliest).and(bandTime.lessThanEqual(latest)),
    fringe,
    float(0),
  )
  // Under reduced motion no rows: every point fades out together.
  const shown = varying(mix(reveal.oneMinus(), burst.oneMinus(), frameInput.motion))

  // Charged points grow, brighten toward the text colour and lose the depth shading.
  const charged = charge.mul(frameInput.motion)
  const lit = glow.mul(charged)
  const dotSize = varying(size.mul(mix(1, near.add(0.5), depth)).mul(lit.add(1)))
  // Pixels between two colour channels.
  const shift = varying(
    max(sin(burst.mul(PI)), edge)
      .mul(split)
      .mul(frameInput.motion),
  )
  const quad = dotSize.add(shift.mul(2))

  // One disc of the point, `dx` across the quad: the accent's red, green and blue each have their
  // own, so a split point shows the colour fringes of chromatic aberration (N-10: no new colour).
  const disc = (dx: Node<'float'>) => {
    const d = uv()
      .sub(vec2(dx.add(0.5), 0.5))
      .div(dotSize.div(quad).mul(0.5))
    const round = float(1).sub(smoothstep(0.2, 1, length(d)))
    return mix(round, step(max(abs(d.x), abs(d.y)), 1), shape)
  }
  const across = shift.div(quad)
  const channels = vec3(disc(across.negate()), disc(float(0)), disc(across))
  const cover = max(channels.x, max(channels.y, channels.z))
  const color = mix(uniform(token('--color-accent')), uniform(token('--color-text')), lit.mul(0.5))

  // WebGPU draws point primitives 1 px wide: each point is an instance of a sprite quad instead.
  const material = new PointsNodeMaterial({
    sizeAttenuation: false,
    depthTest: false,
    transparent: true,
  })
  material.positionNode = point.add(blown)
  material.sizeNode = quad
  material.colorNode = color.mul(channels).div(cover.max(0.001))
  material.opacityNode = cover
    .mul(mix(1, near.mul(0.7).add(0.3), depth.mul(charged.oneMinus())))
    .mul(opacity)
    .mul(frameInput.fade)
    .mul(shown)

  return { material, update }
}

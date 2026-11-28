// src/three/materials/particles/particlesMaterial.ts
import {
  dot,
  float,
  Fn,
  instancedArray,
  instanceIndex,
  length,
  mix,
  modelViewMatrix,
  normalize,
  rotate,
  smoothstep,
  uniform,
  uv,
  varying,
  vec3,
  vec4,
} from 'three/tsl'
import { PointsNodeMaterial, Vector3, type Node, type Sphere } from 'three/webgpu'
import { token } from '../../tsl/color'
import { inBall, random, wander } from '../../tsl/noise'
import { springStep } from '../../tsl/spring'

// The ring's particles (F-10, F-11): a compute pass places each point every frame, from a loose
// cloud to the ring as `assembly` goes 0 → 1, plus a spring offset the cursor pushes; the material draws them.

// The only commands from outside. Scroll (S-10e) and the reveal (S-10f) move them, the test page has sliders.
export const assembly = uniform(1) // 0 = a loose cloud, 1 = every point exactly where it was sampled
export const breathing = uniform(1) // 0 stills the breath, so assembly 1 is the exact ring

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
}

// Set by RingPoints every frame; one set of particles at a time.
export const frameInput = {
  time: uniform(0), // seconds
  dt: uniform(0), // seconds since the last frame
  motion: uniform(1), // 0 under reduced motion: no breath, no cursor, assembly held at 1
  pixel: uniform(0), // metres per CSS pixel at the ring's depth
  cursor: uniform(0), // 1 while a mouse is over the page or a finger is down
  rayOrigin: uniform(new Vector3()), // the cursor as a ray of the particles' camera
  rayDirection: uniform(new Vector3()),
  fade: uniform(1), // 1 = fully drawn; under reduced motion the travel dissolves through 0 instead
}

// The random streams of each point (see noise.ts): its start, place in the cloud, drift and breath.
const STREAM = { start: 0, place: 1, drift: 4, breath: 10 }

// `ring`: the sampled points, xyz after xyz; `bounds`: their bounding sphere. The band lies in the
// export's XY plane, so its axis is Z.
export function createParticles(ring: Float32Array, bounds: Sphere) {
  const count = ring.length / 3
  const ringPoints = instancedArray(ring, 'vec3')
  const offsets = instancedArray(count, 'vec3') // the spring's displacement from the goal
  const velocities = instancedArray(count, 'vec3')
  const positions = instancedArray(count, 'vec3') // what the material draws
  const center = vec3(bounds.center.x, bounds.center.y, bounds.center.z)
  const radius = float(bounds.radius)
  const { path, breath, cursor } = particleTuning
  const { time, dt, motion, pixel } = frameInput

  const update = Fn(() => {
    const seed = float(instanceIndex)

    // Each point sets off at its own random moment and arrives on its own: progress 0 → 1.
    const held = mix(1, assembly, motion)
    const start = random(seed, STREAM.start).mul(path.spread)
    const progress = smoothstep(0, 1, held.sub(start).div(float(1).sub(path.spread)))

    // From its place in the cloud to its place on the ring, turned around the axis less and less.
    const loose = inBall(seed, STREAM.place)
      .mul(radius.mul(path.cloud))
      .add(wander(seed, time.mul(path.speed), STREAM.drift).mul(radius.mul(path.drift)))
      .add(center)
    const fromCenter = mix(loose, ringPoints.element(instanceIndex), progress).sub(center)
    const turned = vec3(
      rotate(fromCenter.xy, float(1).sub(progress).mul(path.vortex)),
      fromCenter.z,
    )
    const sway = wander(seed, time.mul(breath.speed), STREAM.breath)
    const goal = center
      .add(turned)
      .add(sway.mul(breath.amount.mul(pixel).mul(breathing).mul(motion)))
      .toVar()

    // The cursor's ray, and the shortest way from it to the goal.
    const toGoal = goal.sub(frameInput.rayOrigin)
    const away = toGoal.sub(frameInput.rayDirection.mul(dot(toGoal, frameInput.rayDirection)))
    const reach = cursor.radius.mul(pixel)
    const inside = reach.sub(length(away)).max(0)
    // A tiny random nudge gives a direction to a point right on the ray.
    const outward = normalize(away.add(inBall(seed, STREAM.place).mul(reach.mul(0.001))))
    const push = outward.mul(inside.mul(cursor.open).mul(frameInput.cursor).mul(motion))

    // Each point's own spring chases the push and settles back to 0 once the cursor leaves.
    const offset = offsets.element(instanceIndex)
    const velocity = velocities.element(instanceIndex)
    const next = springStep(offset, velocity, push, cursor.stiffness, cursor.damping, dt)
    offset.assign(next.value)
    velocity.assign(next.velocity)
    positions.element(instanceIndex).assign(goal.add(next.value))
  })().compute(count)

  const { size, shape, depth, opacity } = particleTuning.look
  const point = positions.toAttribute()
  const viewDepth = (p: Node<'vec3'>) => modelViewMatrix.mul(vec4(p, 1)).z.negate()
  // 1 for the nearest side of the ring, 0 for the farthest.
  const near = varying(
    viewDepth(center).sub(viewDepth(point)).div(radius).clamp(-1, 1).mul(0.5).add(0.5),
  )
  const round = float(1).sub(smoothstep(0.2, 1, length(uv().sub(0.5)).mul(2)))

  // WebGPU draws point primitives 1 px wide: each point is an instance of a sprite quad instead.
  const material = new PointsNodeMaterial({
    sizeAttenuation: false,
    depthTest: false,
    transparent: true,
  })
  material.positionNode = point
  material.sizeNode = size.mul(mix(1, near.add(0.5), depth))
  material.colorNode = uniform(token('--color-accent'))
  material.opacityNode = mix(round, 1, shape)
    .mul(mix(1, near.mul(0.7).add(0.3), depth))
    .mul(opacity)
    .mul(frameInput.fade)

  return { material, update }
}

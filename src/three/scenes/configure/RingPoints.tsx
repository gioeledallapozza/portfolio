// src/three/scenes/configure/RingPoints.tsx
import { useEffect, useMemo } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js'
import {
  Box3,
  LoadingManager,
  MathUtils,
  PerspectiveCamera,
  Scene,
  Sphere,
  Sprite,
  Vector3,
  type Mesh,
  type WebGPURenderer,
} from 'three/webgpu'
import { engineView, FOV } from '../../../configure/product3d'
import { shown } from '../../../loader/loader'
import type { Phase } from '../../../loader/phases'
import { createParticles, frameInput } from '../../materials/particles/particlesMaterial'

// The ring as particles (F-10, F-11): points on Gioele's export, moved by a compute pass and drawn
// over everything else, in Home's box (data-particles) with a pose of their own.

// One mesh, in metres, with the origin and orientation of the engine's model and the initial levers.
const MODEL_URL = '/models/ring-reveal-classic-round-2ct.glb'
// Fewer on touch screens (refined in S-10h); change these to compare how well the ring reads.
const COUNT = window.matchMedia('(pointer: coarse)').matches ? 2000 : 4000
// A longer frame, after a hitch or a hidden tab, would throw the springs.
const MAX_STEP = 1 / 30 // seconds
// Share of the loader's phase for the download; compiling the points is the rest.
const DOWNLOAD = 0.8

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

// Development only: `?configure-test` lays the points over the real ring, with the engine's camera.
const testPage =
  import.meta.env.DEV && new URLSearchParams(window.location.search).has('configure-test')
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

// Its own manager: Stage reads the default one's count as the share of Work's textures.
const manager = new LoadingManager()
// Moved every frame from outside React, so they live outside it; one RingPoints at a time.
const camera = new PerspectiveCamera()
const target = new Vector3()
// The last pointer, in viewport CSS pixels; `on` while a mouse is over the page or a finger is down.
const pointer = { x: 0, y: 0, on: false }
// The turn starts as the loader leaves, so the first sight is always the three-quarter view.
let turningSince: number | undefined
void shown.then(() => (turningSince = performance.now()))

// Degrees around the vertical: a steady turn, or still for `hold` then a cubic in-out turn of `step`.
function turntable() {
  const { start, smooth, lap, step, turn, hold } = HOME_POSE
  if (reducedMotion.matches || turningSince === undefined) return start
  const time = (performance.now() - turningSince) / 1000
  if (smooth) return start + (360 * time) / lap
  const cycle = hold + turn
  const turns = Math.floor(time / cycle)
  const t = MathUtils.clamp((time - turns * cycle - hold) / turn, 0, 1)
  const eased = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2
  return start + step * (turns + eased)
}

// The ring's particles, reporting their download and compile as one of the loader's phases (F-05).
export function RingPoints({ phase }: { phase: Phase }) {
  const gl = useThree((state) => state.gl)
  const gltf = useLoader(
    GLTFLoader,
    MODEL_URL,
    (loader) => (loader.manager = manager),
    (event) => {
      if (event.lengthComputable) phase.report((DOWNLOAD * event.loaded) / event.total)
    },
  )

  const { scene, sprite, update, bounds } = useMemo(() => {
    let mesh: Mesh | undefined
    gltf.scene.traverse((object) => {
      if ((object as Mesh).isMesh) mesh = object as Mesh
    })
    // The node has no transform, so the geometry's own space is the engine's world space.
    const sampler = new MeshSurfaceSampler(mesh!).build()
    const positions = new Float32Array(COUNT * 3)
    const point = new Vector3()
    for (let i = 0; i < COUNT; i++) {
      sampler.sample(point)
      point.toArray(positions, i * 3)
    }

    const bounds = new Box3().setFromArray(positions).getBoundingSphere(new Sphere())
    const { material, update } = createParticles(positions, bounds)
    const sprite = new Sprite(material)
    sprite.count = COUNT
    sprite.frustumCulled = false // its bounds are one quad at the origin, not the ring

    const scene = new Scene()
    scene.add(sprite)
    return { scene, sprite, update, bounds }
  }, [gltf])

  useEffect(
    () => () => {
      sprite.material.dispose()
      update.dispose()
    },
    [sprite, update],
  )

  // Shaders and the first compute pass under the loader, so the ring is there as it leaves (F-05).
  useEffect(() => {
    void gl.compileAsync(scene, camera).then(() => {
      ;(gl as unknown as WebGPURenderer).compute(update)
      phase.report(1)
    })
  }, [gl, scene, update, phase])

  // On window and in the capture phase, so the pointer still counts over <product-3d> and the
  // HTML. Touch has its own events: pointer events stop as soon as the finger scrolls the page.
  useEffect(() => {
    const move = (x: number, y: number) => Object.assign(pointer, { x, y, on: true })
    const off = () => (pointer.on = false)
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') move(event.clientX, event.clientY)
    }
    const onOut = (event: PointerEvent) => {
      if (event.pointerType !== 'touch' && !event.relatedTarget) off()
    }
    const onTouch = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (touch) move(touch.clientX, touch.clientY)
      else off()
    }
    const options = { capture: true, passive: true }
    const listeners = [
      ['pointermove', onPointer],
      ['pointerdown', onPointer],
      ['pointerout', onOut],
      ['touchstart', onTouch],
      ['touchmove', onTouch],
      ['touchend', onTouch],
      ['touchcancel', onTouch],
      ['blur', off],
    ] as const
    for (const [type, listener] of listeners)
      window.addEventListener(type, listener as EventListener, options)
    return () => {
      for (const [type, listener] of listeners)
        window.removeEventListener(type, listener as EventListener, options)
    }
  }, [])

  // Priority 1 stops R3F drawing the canvas by itself, so this callback draws the page's scene as
  // R3F would, then the points on top. They need a scene and camera of their own: R3F's scene has
  // one camera, which Stage and Work move as they need. Priority-0 callbacks (anchors, carousel)
  // still run first, so the page's scene is up to date.
  useFrame(({ gl, scene: pageScene, camera: pageCamera, size, clock }, delta) => {
    gl.render(pageScene, pageCamera)

    const engine = testPage ? engineView() : null
    const rect = testPage
      ? engine?.rect
      : document.querySelector('[data-particles]')?.getBoundingClientRect()
    // Off screen the canvas draws no more than it did without the points: no compute, no pass.
    if (!rect || rect.width === 0 || rect.bottom <= 0 || rect.top >= size.height) return

    if (engine) {
      // The engine shows its model untransformed (pose `hero`) and the export shares its metres and
      // origin, so copying its camera's eye, aim and vertical fov puts each point where the ring is.
      camera.position.fromArray(engine.camera.position)
      target.fromArray(engine.camera.target)
      camera.fov = engine.camera.fov
    } else {
      // The engine's lens, from just far enough for the bounding sphere to touch the box's narrower
      // side. Turning the camera rather than the points keeps them and the cursor's ray in one space.
      camera.fov = FOV
      const half = MathUtils.degToRad(FOV) / 2
      const narrower = Math.min(half, Math.atan((Math.tan(half) * rect.width) / rect.height))
      target.copy(bounds.center)
      camera.position
        .setFromSphericalCoords(
          (bounds.radius * HOME_POSE.margin) / Math.sin(narrower),
          MathUtils.degToRad(90 - HOME_POSE.tilt),
          MathUtils.degToRad(turntable()),
        )
        .add(target)
    }
    camera.lookAt(target) // the up vector is +Y, as the engine's
    // Depth range only: where a point falls on screen does not depend on near and far.
    const distance = camera.position.distanceTo(target)
    camera.near = distance / 10
    camera.far = distance * 10
    // setViewOffset gives the full frustum (fov, aspect) to an image the size of the box, and shows
    // in the canvas a window of it that starts at minus the box's corner and is as big as the canvas.
    // So inside the box the projection is the pose's, pixel for pixel, and outside it carries on
    // instead of stopping at the edge. Every frame, since scroll and resize move the box; the canvas
    // is fixed at the viewport's top left, so the rect is already in canvas pixels.
    camera.setViewOffset(rect.width, rect.height, -rect.left, -rect.top, size.width, size.height)

    frameInput.time.value = clock.elapsedTime
    frameInput.dt.value = Math.min(delta, MAX_STEP)
    frameInput.motion.value = reducedMotion.matches ? 0 : 1
    // The full frustum spans the box's height: that gives the size of a CSS pixel at the ring.
    frameInput.pixel.value =
      (2 * distance * Math.tan(MathUtils.degToRad(camera.fov) / 2)) / rect.height
    frameInput.cursor.value = pointer.on ? 1 : 0
    if (pointer.on) {
      // The pointer's spot on the canvas, unprojected through the same offset frustum: a ray of
      // the particles' camera, both inside the box and outside it.
      camera.updateMatrixWorld()
      frameInput.rayOrigin.value.copy(camera.position)
      frameInput.rayDirection.value
        .set((pointer.x / size.width) * 2 - 1, 1 - (pointer.y / size.height) * 2, 0.5)
        .unproject(camera)
        .sub(camera.position)
        .normalize()
    }
    ;(gl as unknown as WebGPURenderer).compute(update)

    // No clear in between: the points land on the frame just drawn, and without depth test always
    // in front of it.
    gl.autoClear = false
    gl.render(scene, camera)
    gl.autoClear = true
  }, 1)

  return null
}

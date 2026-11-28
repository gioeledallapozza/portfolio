// src/three/scenes/configure/RingPoints.tsx
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js'
import {
  Box3,
  MathUtils,
  PerspectiveCamera,
  Scene,
  Sphere,
  Sprite,
  Vector3,
  type Mesh,
  type WebGPURenderer,
} from 'three/webgpu'
import type { Product3DElement } from '../../../configure/product3d'
import { createParticles, frameInput } from '../../materials/particles/particlesMaterial'

// The ring as particles (F-10, F-11): points on Gioele's export, moved by a compute pass and drawn
// over everything else with a camera that projects them like <product-3d> does.

// One mesh, in metres, with the origin and orientation of the engine's model and the initial levers.
const MODEL_URL = '/models/ring-reveal-classic-round-2ct.glb'
// Fewer on touch screens (refined in S-10h); change these to compare how well the ring reads.
const COUNT = window.matchMedia('(pointer: coarse)').matches ? 2000 : 4000
// A longer frame, after a hitch or a hidden tab, would throw the springs.
const MAX_STEP = 1 / 30 // seconds
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

// Moved every frame from outside React, so they live outside it; one RingPoints at a time.
const camera = new PerspectiveCamera()
const target = new Vector3()
// The last pointer, in viewport CSS pixels; `on` while a mouse is over the page or a finger is down.
const pointer = { x: 0, y: 0, on: false }

export function RingPoints() {
  const gltf = useLoader(GLTFLoader, MODEL_URL)
  const element = useRef<Product3DElement | null>(null)

  const { scene, sprite, update } = useMemo(() => {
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
    return { scene, sprite, update }
  }, [gltf])

  useEffect(
    () => () => {
      sprite.material.dispose()
      update.dispose()
    },
    [sprite, update],
  )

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
  // one camera, which Stage and Work move as they need, while the points need the engine's.
  // Priority-0 callbacks (anchors, carousel) still run first, so the page's scene is up to date.
  useFrame(({ gl, scene: pageScene, camera: pageCamera, size, clock }, delta) => {
    gl.render(pageScene, pageCamera)

    // Looked up again only when the test page remounts the element.
    if (!element.current?.isConnected) element.current = document.querySelector('product-3d')
    const el = element.current
    // null until `ready`, then always the camera of `ready` (see the debt in ARCHITECTURE).
    const engine = el?.camera
    const rect = el?.getBoundingClientRect()
    if (!engine || !rect || rect.width === 0 || rect.height === 0) return

    // The engine shows its model untransformed (pose `hero`) and the export shares its metres and
    // origin, so copying its camera's eye, aim and vertical fov puts each point where the ring is.
    // The up vector is +Y for both.
    camera.position.fromArray(engine.position)
    camera.lookAt(...engine.target)
    camera.fov = engine.fov
    // Depth range only: where a point falls on screen does not depend on near and far.
    const distance = camera.position.distanceTo(target.fromArray(engine.target))
    camera.near = distance / 10
    camera.far = distance * 10
    // The engine's frustum fills its element, ours fills the whole canvas. setViewOffset gives the
    // full frustum (fov, aspect) to an image the size of the element, and shows in the canvas a
    // window of it that starts at minus the element's corner and is as big as the canvas. So inside
    // the element's rect the projection is the engine's, pixel for pixel, and outside it carries on
    // instead of stopping at the edge. Every frame, since scroll and resize move the rect; the
    // canvas is fixed at the viewport's top left, so the rect is already in canvas pixels.
    camera.setViewOffset(rect.width, rect.height, -rect.left, -rect.top, size.width, size.height)

    frameInput.time.value = clock.elapsedTime
    frameInput.dt.value = Math.min(delta, MAX_STEP)
    frameInput.motion.value = reducedMotion.matches ? 0 : 1
    // The full frustum spans the element's height: that gives the size of a CSS pixel at the ring.
    frameInput.pixel.value =
      (2 * distance * Math.tan(MathUtils.degToRad(camera.fov) / 2)) / rect.height
    frameInput.cursor.value = pointer.on ? 1 : 0
    if (pointer.on) {
      // The pointer's spot on the canvas, unprojected through the same offset frustum: a ray of
      // the particles' camera, both inside the element and outside it.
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

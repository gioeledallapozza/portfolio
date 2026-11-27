// src/three/scenes/configure/RingPoints.tsx
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js'
import { float, instancedBufferAttribute, uniform } from 'three/tsl'
import {
  InstancedBufferAttribute,
  PerspectiveCamera,
  PointsNodeMaterial,
  Scene,
  Sprite,
  Vector3,
  type Mesh,
} from 'three/webgpu'
import type { Product3DElement } from '../../../configure/product3d'
import { token } from '../../tsl/color'

// The ring as particles (F-11): still points on Gioele's export, drawn over everything else with a
// camera that projects them like <product-3d> does, so they lie on the real ring.

// One mesh, in metres, with the origin and orientation of the engine's model and the initial levers.
const MODEL_URL = '/models/ring-reveal-classic-round-2ct.glb'
const COUNT = 4000
const SIZE = 2 // CSS pixels

// Moved every frame from outside React, so they live outside it; one RingPoints at a time.
const camera = new PerspectiveCamera()
const target = new Vector3()

export function RingPoints() {
  const gltf = useLoader(GLTFLoader, MODEL_URL)
  const element = useRef<Product3DElement | null>(null)

  const { scene, sprite } = useMemo(() => {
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

    // WebGPU draws point primitives 1 px wide: each point is an instance of a sprite quad instead.
    const material = new PointsNodeMaterial({ sizeAttenuation: false, depthTest: false })
    material.positionNode = instancedBufferAttribute(new InstancedBufferAttribute(positions, 3))
    material.sizeNode = float(SIZE)
    material.colorNode = uniform(token('--color-accent'))
    const sprite = new Sprite(material)
    sprite.count = COUNT
    sprite.frustumCulled = false // its bounds are one quad at the origin, not the ring

    const scene = new Scene()
    scene.add(sprite)
    return { scene, sprite }
  }, [gltf])

  useEffect(() => () => sprite.material.dispose(), [sprite])

  // Priority 1 stops R3F drawing the canvas by itself, so this callback draws the page's scene as
  // R3F would, then the points on top. They need a scene and camera of their own: R3F's scene has
  // one camera, which Stage and Work move as they need, while the points need the engine's.
  // Priority-0 callbacks (anchors, carousel) still run first, so the page's scene is up to date.
  useFrame(({ gl, scene: pageScene, camera: pageCamera, size }) => {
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

    // No clear in between: the points land on the frame just drawn, and without depth test always
    // in front of it.
    gl.autoClear = false
    gl.render(scene, camera)
    gl.autoClear = true
  }, 1)

  return null
}

// src/three/Stage.tsx
import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { DefaultLoadingManager, WebGPURenderer } from 'three/webgpu'
import { Fallible } from '../Fallible'
import { timedOut } from '../loader/loader'
import type { Phase } from '../loader/phases'
import { sections } from '../sections'
import { RingPoints } from './scenes/configure/RingPoints'
import { CAMERA, SectionAnchor } from './SectionAnchor'

// The single canvas behind the page (A-01). three falls back to WebGL2 by itself when WebGPU
// is missing; `?webgl` forces it. With no backend at all, or past the loader's time limit, it unmounts.

const query = new URLSearchParams(window.location.search)
const forceWebGL = query.has('webgl')
const debug = query.has('debug')

// Development only: `?inspector` opens the three.js Inspector with the tuning of the scenes.
const InspectorPanel =
  import.meta.env.DEV && query.has('inspector')
    ? lazy(() => import('./inspector/InspectorPanel'))
    : null

const sceneCount = sections.filter((section) => section.Scene).length
// Each scene's compiled share, 0…1.
const compiled = new Map<string, number>()

// The particles failed: the loader stops waiting for them.
function dropParticles(error: unknown, phase: Phase) {
  console.error('[stage] particles dropped:', error)
  phase.skip()
}

// The loader's phases this stage reports (F-05).
interface StageProps {
  textures: Phase
  compile: Phase
  particles: Phase
}

// Fixed canvas that mounts the scene of every section that has one, and the ring's particles.
export function Stage({ textures, compile, particles }: StageProps) {
  const [off, setOff] = useState(false)

  // Past the loader's time limit the grid stays for the whole visit: no swap under the user's eyes (F-23).
  useEffect(() => {
    void timedOut.then(() => setOff(true))
  }, [])

  // Every scene texture goes through three's default manager: its count is the loader's share.
  useEffect(() => {
    DefaultLoadingManager.onProgress = (_url, loaded, total) => textures.report(loaded / total)
  }, [textures])

  // The bar moves with the compile instead of waiting for its end: in Safari it takes seconds (F-05).
  const onCompile = useCallback(
    (id: string, share: number) => {
      compiled.set(id, share)
      const done = [...compiled.values()].reduce((sum, value) => sum + value, 0)
      compile.report(done / sceneCount)
      // A scene without textures leaves the manager silent.
      if (done === sceneCount) textures.report(1)
    },
    [compile, textures],
  )

  if (off) return null

  return (
    <div className="stage">
      <Canvas
        // Pointer events come from the whole page, since the HTML sits on top of the canvas.
        eventSource={document.getElementById('root')!}
        eventPrefix="client"
        // Narrow lens: the prism curves without fisheye. No tone mapping: the cards keep the
        // colours of the HTML images, so the zoom into the detail has no visible seam (F-22).
        camera={{ fov: CAMERA.fov, position: [0, 0, CAMERA.distance] }}
        flat
        // An object, because `false` makes R3F set PCFSoftShadowMap, which WebGPURenderer no longer has.
        shadows={{ enabled: false }}
        gl={async ({ canvas }) => {
          // <Canvas> always hands over its own DOM canvas, never an OffscreenCanvas.
          const renderer = new WebGPURenderer({
            canvas: canvas as HTMLCanvasElement,
            antialias: true,
            forceWebGL,
          })
          try {
            await renderer.init()
          } catch (error) {
            console.error('[stage] renderer.init() failed:', error)
            // Nothing more to wait for: the loader leaves on the fonts alone (N-03).
            textures.skip()
            compile.skip()
            particles.skip()
            setOff(true)
            throw error
          }
          // Also with `?debug`, whose panel reads it from the console (N-12).
          if (import.meta.env.DEV || debug) {
            const backend = 'isWebGLBackend' in renderer.backend ? 'webgl2' : 'webgpu'
            console.info(`[stage] renderer.init() ok, backend: ${backend}`)
          }
          return renderer
        }}
      >
        {sections.map(
          ({ id, Scene }) =>
            Scene && (
              <SectionAnchor key={id} id={id} onCompile={onCompile}>
                <Scene />
              </SectionAnchor>
            ),
        )}
        {/* Not a section's scene: it has its own camera and travels between Home and Configure.
            Without it Work keeps its carousel and the real ring shows without particles. */}
        <Fallible onError={(error) => dropParticles(error, particles)}>
          <Suspense fallback={null}>
            <RingPoints phase={particles} />
          </Suspense>
        </Fallible>
        {InspectorPanel && (
          <Suspense fallback={null}>
            <InspectorPanel />
          </Suspense>
        )}
      </Canvas>
    </div>
  )
}

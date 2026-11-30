// src/configure/Product3D.tsx
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { shown } from '../loader/loader'
import {
  FOV,
  FRONT,
  INITIAL_LEVERS,
  INITIAL_TEXTS,
  loadProduct3d,
  MODEL,
  particles,
  setVisible,
  type ConfiguratorState,
  type IssueDetail,
  type Product3DElement,
  type ReadyDetail,
  type TierDetail,
} from './product3d'

// The configurator in Configure (F-12): the module loads with the page and the element is created
// as soon as it is defined, under the loader, hidden, with the initial levers and texts; the reveal
// (reveal.ts) shows it.

// From the start, not when Configure renders, and without the loader waiting (A-09).
const defined = loadProduct3d()

const log = (line: string) => import.meta.env.DEV && console.info('[product-3d]', line)
const issue = ({ product, element, message }: IssueDetail) => `${product} · ${element} · ${message}`

// Development only: what the engine's start costs the page (the typing, the particles) from now
// until the returned function, which describes it.
function measure() {
  const start = performance.now()
  const cost = { tasks: 0, blocked: 0, longest: 0, frames: 0, slow: 0 }
  let last = start
  let id = requestAnimationFrame(function frame(now) {
    cost.frames++
    if (now - last > 25) cost.slow++
    last = now
    id = requestAnimationFrame(frame)
  })
  const observer = new PerformanceObserver((list) => {
    for (const { duration } of list.getEntries()) {
      cost.tasks++
      cost.blocked += duration
      cost.longest = Math.max(cost.longest, duration)
    }
  })
  observer.observe({ type: 'longtask' })
  return () => {
    cancelAnimationFrame(id)
    observer.disconnect()
    const ms = (value: number) => `${Math.round(value)} ms`
    return (
      `${ms(performance.now() - start)} after creation; meanwhile ${cost.tasks} long tasks, ` +
      `${ms(cost.blocked)} blocked, longest ${ms(cost.longest)}; ${cost.slow} of ${cost.frames} frames over 25 ms`
    )
  }
}

// The hidden <product-3d>, filling its box; `onState` follows its events.
export function Product3D({ onState }: { onState: (state: ConfiguratorState) => void }) {
  const [created, setCreated] = useState(false)
  const [opened, setOpened] = useState(false)
  const [ready, setReady] = useState(false)
  const withParticles = useSyncExternalStore(particles.subscribe, particles.get)
  const element = useRef<Product3DElement>(null)
  const stop = useRef<() => string>(undefined)

  useEffect(() => {
    void shown.then(() => setOpened(true))
  }, [])

  // No particles once the loader has gone, so no reveal (S-10h): the ring shows at once with a
  // fade, its commands live, and off screen the engine still pauses.
  const direct = opened && ready && !withParticles
  useEffect(() => {
    const el = element.current
    const stage = el?.parentElement
    if (!direct || !el || !stage) return
    stage.dataset.reveal = 'direct'
    // The particles may have mounted under the loader and painted the reveal closed before it
    // timed out: back to the CSS defaults, the whole circle with no lines or flash.
    for (const name of ['--reveal-clip', '--reveal-cuts', '--reveal-flash'])
      stage.style.removeProperty(name)
    stage.style.setProperty('--reveal-opacity', '0')
    for (const box of [stage, document.querySelector<HTMLElement>('.configure-controls')])
      if (box) box.inert = false
    const observer = new IntersectionObserver(([entry]) => {
      setVisible('#configure', entry.isIntersecting)
      stage.style.setProperty('--reveal-opacity', entry.isIntersecting ? '1' : '0')
    })
    observer.observe(stage)
    // A late error or poster: hidden again, as the reveal would.
    return () => {
      observer.disconnect()
      setVisible('#configure', false)
      stage.inert = true
    }
  }, [direct])

  useEffect(() => {
    let live = true
    // Under the loader, which does not wait for it: its start blocks the thread there, not after.
    defined.then(
      () => {
        if (!live) return
        if (import.meta.env.DEV) stop.current = measure()
        setCreated(true)
      },
      (error: unknown) => {
        log(`module failed: ${String(error)}`)
        if (live) onState('fallback')
      },
    )
    return () => {
      live = false
    }
  }, [onState])

  if (!created) return null
  return (
    // Created hidden; from then on the reveal, or the direct show, sets `visible` itself. React
    // sets a property only when its value changes between renders, so it never undoes them.
    <product-3d
      ref={element}
      model={MODEL}
      levers={INITIAL_LEVERS}
      texts={INITIAL_TEXTS}
      visible={false}
      onready={(event: CustomEvent<ReadyDetail>) => {
        log(`ready while hidden, ${stop.current?.()}`)
        onState('ready')
        setReady(true)
        const { position, target, fov } = event.detail.camera
        if (fov !== FOV) log(`fov ${fov}, not ${FOV}`)
        const away = position.map((value, i) => value - target[i])
        const off = away.map((value, i) => value / Math.hypot(...away) - FRONT[i])
        if (Math.hypot(...target, ...off) > 1e-6)
          log(`camera ${JSON.stringify(event.detail.camera)}, not on FRONT from the origin`)
      }}
      ontier={(event: CustomEvent<TierDetail>) => {
        log(`tier ${event.detail.tier}: ${event.detail.reason}`)
        if (event.detail.tier !== 'poster') return
        onState('fallback')
        setReady(false)
      }}
      oninvalid={(event: CustomEvent<IssueDetail>) => log(`invalid: ${issue(event.detail)}`)}
      onerror={(event: CustomEvent<IssueDetail>) => {
        log(`error, ${stop.current?.()}: ${issue(event.detail)}`)
        onState('fallback')
        setReady(false)
      }}
    />
  )
}

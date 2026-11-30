// src/configure/Product3D.tsx
import { useEffect, useRef, useState } from 'react'
import { shown } from '../loader/loader'
import {
  FOV,
  FRONT,
  INITIAL_LEVERS,
  INITIAL_TEXTS,
  loadProduct3d,
  MODEL,
  type ConfiguratorState,
  type IssueDetail,
  type ReadyDetail,
  type TierDetail,
} from './product3d'

// The configurator in Configure (F-12): the module loads with the page and the element is created
// once the loader has gone, hidden, with the initial levers and texts; the reveal (reveal.ts) shows it.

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
  const stop = useRef<() => string>(undefined)

  useEffect(() => {
    let live = true
    Promise.all([defined, shown]).then(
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
    // Created hidden; from then on the reveal sets `visible` itself. React sets a property only
    // when its value changes between renders, so it never undoes the reveal.
    <product-3d
      model={MODEL}
      levers={INITIAL_LEVERS}
      texts={INITIAL_TEXTS}
      visible={false}
      onready={(event: CustomEvent<ReadyDetail>) => {
        log(`ready while hidden, ${stop.current?.()}`)
        onState('ready')
        const { position, target, fov } = event.detail.camera
        if (fov !== FOV) log(`fov ${fov}, not ${FOV}`)
        const away = position.map((value, i) => value - target[i])
        const off = away.map((value, i) => value / Math.hypot(...away) - FRONT[i])
        if (Math.hypot(...target, ...off) > 1e-6)
          log(`camera ${JSON.stringify(event.detail.camera)}, not on FRONT from the origin`)
      }}
      ontier={(event: CustomEvent<TierDetail>) => {
        log(`tier ${event.detail.tier}: ${event.detail.reason}`)
        if (event.detail.tier === 'poster') onState('fallback')
      }}
      oninvalid={(event: CustomEvent<IssueDetail>) => log(`invalid: ${issue(event.detail)}`)}
      onerror={(event: CustomEvent<IssueDetail>) => {
        log(`error, ${stop.current?.()}: ${issue(event.detail)}`)
        onState('fallback')
      }}
    />
  )
}

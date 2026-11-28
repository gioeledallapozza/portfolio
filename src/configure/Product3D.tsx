// src/configure/Product3D.tsx
import { useEffect, useRef, useState } from 'react'
import { shown } from '../loader/loader'
import {
  FOV,
  FRONT,
  INITIAL_LEVERS,
  loadProduct3d,
  MODEL,
  type IssueDetail,
  type ReadyDetail,
  type TierDetail,
} from './product3d'

// The configurator in Configure (F-12): the module loads with the page and the element is created
// once the loader has gone, hidden, with the initial levers; the reveal (S-10f) will show it.

// From the start, not when Configure renders, and without the loader waiting (A-09).
const defined = loadProduct3d()

const log = (line: string) => import.meta.env.DEV && console.info('[product-3d]', line)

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

// The hidden <product-3d>, filling its box.
export function Product3D() {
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
      (error: unknown) => log(`module failed: ${String(error)}`),
    )
    return () => {
      live = false
    }
  }, [])

  if (!created) return null
  return (
    <product-3d
      model={MODEL}
      levers={INITIAL_LEVERS}
      visible={false}
      onready={(event: CustomEvent<ReadyDetail>) => {
        log(`ready while hidden, ${stop.current?.()}`)
        const { position, target, fov } = event.detail.camera
        if (fov !== FOV) log(`fov ${fov}, not ${FOV}`)
        const away = position.map((value, i) => value - target[i])
        const off = away.map((value, i) => value / Math.hypot(...away) - FRONT[i])
        if (Math.hypot(...target, ...off) > 1e-6)
          log(`camera ${JSON.stringify(event.detail.camera)}, not on FRONT from the origin`)
      }}
      ontier={(event: CustomEvent<TierDetail>) =>
        log(`tier ${event.detail.tier}: ${event.detail.reason}`)
      }
      oninvalid={(event: CustomEvent<IssueDetail>) => log(`invalid: ${event.detail.message}`)}
      onerror={(event: CustomEvent<IssueDetail>) =>
        log(`error, ${stop.current?.()}: ${event.detail.message}`)
      }
    />
  )
}

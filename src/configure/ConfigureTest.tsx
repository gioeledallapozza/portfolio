// src/configure/ConfigureTest.tsx
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { assembly, breathing } from '../three/materials/particles/particlesMaterial'
import {
  INITIAL_LEVERS,
  loadProduct3d,
  MODEL,
  type IssueDetail,
  type Product3DElement,
  type ReadyDetail,
  type TierDetail,
} from './product3d'

// Development only (`?configure-test`, S-10a…S-10c): <product-3d> over the page, with lever buttons,
// events, status and timings on screen, and the particles over the real ring with their two commands.

const CAMERA_DELAY = 1500 // ms after a change, to log the camera once the engine has applied it

interface Change {
  label: string
  levers?: Record<string, string>
  texts?: Record<string, string>
}

const lever = (key: string, values: string[]): Change[] =>
  values.map((value) => ({ label: `${key} ${value}`, levers: { [key]: value } }))

const ENGRAVINGS = [
  { engraving: 'GDP', 'engraving-font': 'Fraunces' },
  { engraving: 'Forever', 'engraving-font': 'Allura' },
  { engraving: 'Always yours', 'engraving-font': 'GreatVibes' },
  {
    engraving: 'A very long engraving that should never fit inside the band',
    'engraving-font': 'Fraunces',
  },
]

// Every lever and text the engine takes; the stone follows the setting's shape.
const CHANGES: Change[] = [
  ...lever('metal', ['gold-18k-yellow', 'gold-18k-rose', 'gold-18k-white']),
  ...lever('gem', ['diamond', 'ruby', 'sapphire', 'emerald']),
  ...[
    'setting-rail-round',
    'setting-rail-pear',
    'setting-classic-round',
    'setting-classic-pear',
  ].map((setting) => ({
    label: setting,
    levers: { setting, stone: setting.endsWith('pear') ? 'stone-pear' : 'stone-round' },
  })),
  // Carat is any number from 0.5 to 2: the last two are refused on purpose, the engine should fire
  // `invalid` and keep the previous carat.
  ...lever('carat', ['0.5', '0.75', '1', '1.5', '2', 'abc', '3']),
  ...ENGRAVINGS.map((texts) => ({
    label: `${texts['engraving-font']} "${texts.engraving.slice(0, 16)}"`,
    texts,
  })),
]

const ms = (from: number) => `${Math.round(performance.now() - from)} ms`

export default function ConfigureTest() {
  const [defined, setDefined] = useState(false)
  const [mount, setMount] = useState(0)
  const [startHidden, setStartHidden] = useState(false)
  const [visible, setVisible] = useState(true)
  const [points, setPoints] = useState(false)
  const [levers, setLevers] = useState(INITIAL_LEVERS)
  const [texts, setTexts] = useState<Record<string, string>>(ENGRAVINGS[0])
  const [log, setLog] = useState<string[]>([])
  const [status, setStatus] = useState('')
  const element = useRef<Product3DElement>(null)
  const created = useRef(0)
  // Stable, or React would call it again on every render and reset the creation time.
  const attach = useCallback((el: Product3DElement | null) => {
    element.current = el
    if (el) created.current = performance.now()
  }, [])

  const write = (line: string) => {
    console.log('[configure-test]', line)
    setLog((lines) => [line, ...lines].slice(0, 30))
  }

  useEffect(() => {
    const start = performance.now()
    loadProduct3d().then(
      () => {
        write(`module defined in ${ms(start)}`)
        setDefined(true)
      },
      (error: unknown) => write(`module failed: ${String(error)}`),
    )
  }, [])

  // status and camera have no change event: polled for the screen.
  useEffect(() => {
    const id = setInterval(() => {
      const el = element.current
      setStatus(
        el
          ? `status ${el.status} · camera ${JSON.stringify(el.camera)} · levers as ${
              el.hasAttribute('levers') ? 'ATTRIBUTE' : typeof el.levers
            } · texts as ${el.hasAttribute('texts') ? 'ATTRIBUTE' : typeof el.texts}`
          : 'no element',
      )
    }, 100)
    return () => clearInterval(id)
  }, [])

  const remount = (hidden: boolean) => {
    setStartHidden(hidden)
    setVisible(!hidden)
    setLevers(INITIAL_LEVERS)
    setTexts(ENGRAVINGS[0])
    setMount((n) => n + 1)
  }

  // Applies a change and logs the camera after it, to see whether the framing depends on the setup.
  const apply = (change: Change) => {
    if (change.levers) setLevers((current) => ({ ...current, ...change.levers }))
    if (change.texts) setTexts(change.texts)
    setTimeout(() => {
      const el = element.current
      write(`${change.label} → status ${el?.status} · camera ${JSON.stringify(el?.camera)}`)
    }, CAMERA_DELAY)
  }

  const show = () => {
    const start = performance.now()
    setVisible(true)
    // No event marks the element on screen: two frames after the property is set is the first paint.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => write(`visible → painted in ${ms(start)}`)),
    )
  }

  return (
    <div id="configure-test" style={styles.page}>
      <div style={styles.controls}>
        <button onClick={() => remount(false)}>remount</button>
        <button onClick={() => remount(true)}>remount hidden</button>
        <button onClick={show} disabled={visible}>
          visible = true
        </button>
        <button onClick={() => setPoints(!points)}>points {points ? 'on' : 'off'}</button>
        <label>
          assembly{' '}
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            defaultValue={assembly.value}
            onChange={(e) => (assembly.value = e.target.valueAsNumber)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            defaultChecked={breathing.value === 1}
            onChange={(e) => (breathing.value = e.target.checked ? 1 : 0)}
          />{' '}
          breathing
        </label>
        {CHANGES.map((change) => (
          <button key={change.label} onClick={() => apply(change)}>
            {change.label}
          </button>
        ))}
      </div>
      {/* RingPoints is always drawn in the stage, which sits behind this opaque page: the switch only
          lifts the stage over it, letting clicks and drags through. */}
      {points && <style>{'.stage { z-index: 11; pointer-events: none; }'}</style>}
      <p style={styles.status}>
        mount {mount} {startHidden && '(hidden)'} · {status}
      </p>
      {defined && (
        <product-3d
          key={mount}
          ref={attach}
          style={styles.box}
          model={MODEL}
          levers={levers}
          texts={texts}
          visible={visible}
          onready={(e: CustomEvent<ReadyDetail>) =>
            write(`ready in ${ms(created.current)} · ${JSON.stringify(e.detail.camera)}`)
          }
          ontier={(e: CustomEvent<TierDetail>) =>
            write(`tier in ${ms(created.current)} · ${JSON.stringify(e.detail)}`)
          }
          oninvalid={(e: CustomEvent<IssueDetail>) =>
            write(`invalid · ${e.detail.product} · ${e.detail.element} · ${e.detail.message}`)
          }
          onerror={(e: CustomEvent<IssueDetail>) =>
            write(`error · ${e.detail.product} · ${e.detail.element} · ${e.detail.message}`)
          }
        />
      )}
      <ol style={styles.log}>
        {log.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ol>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  page: {
    position: 'fixed',
    inset: 0,
    zIndex: 10,
    overflow: 'auto',
    padding: 16,
    background: 'var(--color-bg)',
    color: 'var(--color-text)',
    font: '12px var(--font-body)',
  },
  controls: { display: 'flex', flexWrap: 'wrap', gap: 4 },
  status: { margin: '8px 0', wordBreak: 'break-all' },
  // The element does not start without an explicit size.
  box: {
    display: 'block',
    width: 'min(100%, 900px)',
    height: '60vh',
    margin: '0 auto',
    outline: '1px dashed var(--color-muted)',
  },
  log: { color: 'var(--color-muted)', wordBreak: 'break-all' },
}

// src/debug/panel.ts
import './panel.css'
import { particles, type Product3DElement } from '../configure/product3d'
import { shown, timedOut } from '../loader/loader'
import { listPhases, loadedShare } from '../loader/phases'

// `?debug` (N-12): what a phone without a console needs to tell, as selectable text over the page.
// It only watches the console, the DOM and the loader, outside React, so it outlives a crash there.

const MAX_LINES = 400
const PRODUCT_EVENTS = ['tier', 'ready', 'error', 'invalid'] as const

const log: string[] = []
let loaderGone = false
let timedOutAt: number | null = null
let backend = '?'
let frames = 0
let fps = 0
let worstGap = 0

const seconds = (ms = performance.now()) => `${(ms / 1000).toFixed(2)}s`

function text(value: unknown): string {
  if (value instanceof Error)
    return `${value.name}: ${value.message} @ ${value.stack?.split('\n')[1]?.trim() ?? ''}`
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

// The backend comes from Stage's own line (printed in production only with ?debug).
const backendLine = /renderer\.init\(\) ok, backend: (\w+)/

// One timestamped line; under the loader it says so, for "when, against the loader".
function note(line: string) {
  backend = line.match(backendLine)?.[1] ?? backend
  log.push(`${seconds()}${loaderGone ? '' : ' [loader]'} ${line}`)
  if (log.length > MAX_LINES) log.shift()
}

// The console, both three.js copies included: their device losses and uncaptured errors log there.
for (const level of ['error', 'warn', 'info', 'log'] as const) {
  const original = console[level].bind(console)
  console[level] = (...args: unknown[]) => {
    note(`console.${level}: ${args.map(text).join(' ')}`)
    original(...args)
  }
}
window.addEventListener('error', (event) =>
  note(`onerror: ${event.message} (${event.filename}:${event.lineno})`),
)
window.addEventListener('unhandledrejection', (event) =>
  note(`unhandledrejection: ${text(event.reason)}`),
)

void timedOut.then(() => {
  timedOutAt = performance.now()
  note('loader TIMED OUT: the 3D stage unmounts (F-23)')
})
void shown.then(() => {
  note('loader gone')
  loaderGone = true
})

particles.subscribe(() => note(`particles mounted: ${particles.get() ? 'yes' : 'no'}`))

// Phases: a line whenever one moves, so the photo shows which one stalled and when.
let lastPhases = ''
function watchPhases() {
  const now = listPhases()
    .map(
      ({ name, weight, fraction }) => `${name}${weight ? '' : '(skipped)'} ${fraction.toFixed(2)}`,
    )
    .join(' · ')
  if (now !== lastPhases) note(`phases: ${now}`)
  lastPhases = now
}

// Context losses on each canvas, ours and the engine's (its shadow root is open).
const watched = new WeakSet<HTMLCanvasElement>()
function watchCanvas(canvas: HTMLCanvasElement | null | undefined, owner: string) {
  if (!canvas || watched.has(canvas)) return
  watched.add(canvas)
  canvas.addEventListener('webglcontextlost', () => note(`${owner}: webglcontextlost`))
  canvas.addEventListener('webglcontextrestored', () => note(`${owner}: webglcontextrestored`))
}

// <product-3d>'s events, from the moment it is in the DOM: before that it fires none.
let product: Product3DElement | null = null
let lastStatus = ''
function watchProduct() {
  const el = document.querySelector<Product3DElement>('product-3d')
  if (!el || el === product) return
  product = el
  note('<product-3d> created')
  for (const type of PRODUCT_EVENTS)
    el.addEventListener(type, (event) =>
      note(`<product-3d> ${type} ${text((event as CustomEvent).detail)}`),
    )
}
new MutationObserver(watchProduct).observe(document.documentElement, {
  childList: true,
  subtree: true,
})

// Frame rate: Safari advances three's compileAsync one frame at a time, so a slow rAF slows the loader.
let last = performance.now()
requestAnimationFrame(function frame(now) {
  frames++
  worstGap = Math.max(worstGap, now - last)
  last = now
  requestAnimationFrame(frame)
})
setInterval(() => {
  fps = frames
  frames = 0
}, 1000)

const size = (canvas: HTMLCanvasElement | null | undefined) =>
  canvas
    ? `${canvas.width}×${canvas.height}, dpr ${(canvas.width / (canvas.clientWidth || 1)).toFixed(2)}`
    : 'none'

function facts() {
  const ours = document.querySelector<HTMLCanvasElement>('.stage canvas')
  const theirs = product?.shadowRoot?.querySelector('canvas')
  watchCanvas(ours, 'our canvas')
  watchCanvas(theirs, 'engine canvas')
  const stage = document.querySelector<HTMLElement>('.configure-stage')
  const html = document.documentElement
  const media = (query: string) => (matchMedia(query).matches ? 'yes' : 'no')
  return [
    `ua: ${navigator.userAgent}`,
    `devicePixelRatio ${devicePixelRatio} · screen ${screen.width}×${screen.height} · viewport ${innerWidth}×${innerHeight} · coarse ${media('(pointer: coarse)')} · reduced motion ${media('(prefers-reduced-motion: reduce)')} · cores ${navigator.hardwareConcurrency} · navigator.gpu ${'gpu' in navigator ? 'yes' : 'no'}`,
    `rAF ${fps}/s · worst gap ${Math.round(worstGap)} ms`,
    `our canvas: ${size(ours)} · backend ${backend}`,
    `engine canvas: ${size(theirs)}`,
    `loader: ${loaderGone ? 'gone' : 'on'} · share ${Math.round(loadedShare() * 100)}% · timed out ${timedOutAt === null ? 'no' : `yes at ${seconds(timedOutAt)}`}`,
    `phases: ${lastPhases}`,
    `stage: ${html.dataset.stage ?? 'grid'} · particles ${particles.get() ? 'mounted' : 'not mounted'}`,
    `<product-3d>: status ${product?.status ?? 'absent'} · visible ${product?.visible ?? '-'} · configurator ${document.querySelector<HTMLElement>('[data-configurator]')?.dataset.configurator ?? '-'} · reveal ${stage?.dataset.reveal ?? 'particles'} · clip ${product ? getComputedStyle(product).clipPath : '-'}`,
  ].join('\n')
}

// The panel: facts on top, then the log; Copy puts all of it on the clipboard, to paste in a message.
const panel = document.createElement('section')
panel.className = 'debug-panel'
panel.innerHTML = `<div class="debug-bar"><b>?debug</b><button data-copy>Copy</button><button data-fold>Fold</button></div><pre></pre>`
const pre = panel.querySelector('pre')!
const all = () => `${facts()}\n\n${log.join('\n')}`
panel.querySelector('[data-copy]')!.addEventListener('click', (event) => {
  const button = event.currentTarget as HTMLButtonElement
  navigator.clipboard.writeText(all()).then(
    () => (button.textContent = 'Copied'),
    () => (button.textContent = 'Copy failed: select the text'),
  )
})
panel
  .querySelector('[data-fold]')!
  .addEventListener('click', () => panel.toggleAttribute('data-folded'))
document.body.append(panel)

setInterval(() => {
  watchPhases()
  watchProduct()
  if (product && product.status !== lastStatus) note(`<product-3d> status ${product.status}`)
  lastStatus = product?.status ?? ''
  // Not while the tester is selecting text: rewriting the <pre> would drop the selection.
  if (!getSelection()?.toString()) pre.textContent = all()
}, 250)
note('debug panel on')

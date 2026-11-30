// src/three/scenes/configure/reveal.ts
import { MathUtils } from 'three/webgpu'
import { setVisible, type ConfiguratorState } from '../../../configure/product3d'
import { meter, reducedMotion } from './travel'

// The reveal of the real ring (F-11): one value 0 → 1 in time, and the table of bands that both
// layers read, the element's clip-path here and the particles in their shader.

// Seconds and shares; the same path backwards hides the ring.
export const REVEAL = {
  charge: 0.25, // the particles tighten and light up, no band open yet
  bands: 0.45, // from the first band opening to the last particle gone
  spread: 0.6, // share of the bands' time over which they open, one after another
  flash: 0.35, // share at the end of the bands' time taken by the scanline flash
  fade: 0.3, // the cross-fade that replaces it all under reduced motion
  hide: 0.95, // travel below which a revealed ring hides again: no flicker for whoever stops at 1
}

// Share of the value taken by the charge; the bands take the rest.
export const CHARGE = REVEAL.charge / (REVEAL.charge + REVEAL.bands)

// The box in horizontal rows, grouped like the glass bands (glassBand, A-10): six thick bands of
// four rows, some split into single rows. Each row opens at its own point of the bands' time; the
// order is fixed, the same at every visit.
const ROWS = 24
const random = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453
  return x - Math.floor(x)
}
const raw = Array.from({ length: ROWS }, (_, row) => {
  const thick = Math.floor(row / 4)
  return random((random(thick) > 0.55 ? 100 + row : thick) + 7)
})
const low = Math.min(...raw)
const high = Math.max(...raw)
// Stretched to [0, spread]: the first band opens as the charge ends, the last one at `spread`.
export const rowStarts = raw.map((value) => ((value - low) / (high - low)) * REVEAL.spread)

// The bands' own time, 0 → 1, from the reveal's value.
export const bandTime = (value: number) => MathUtils.clamp((value - CHARGE) / (1 - CHARGE), 0, 1)

let value = 0
let wanted = false
let painted = -1

// How much the particles stay pinned to Configure's box (travel at 1): fully while any band is open,
// let go during the charge, so on the way back they leave for Home only once the ring is covered.
export const pin = () => MathUtils.clamp(value / CHARGE, 0, 1)

// This frame's value, from the travel `t` (raw, not eased) and whether ready has come and the pose
// has settled on it; moves the element's layer and returns the value for the particles' layer.
export function reveal(t: number, ready: boolean, delta: number) {
  const stage = document.querySelector<HTMLElement>('[data-particles="configure"]')
  const state = document.querySelector<HTMLElement>('[data-configurator]')?.dataset.configurator as
    ConfiguratorState | undefined
  if (!stage) return value
  const still = reducedMotion.matches

  // Hysteresis: shown at 1, hidden only below `hide`. A fallback, even a late error, hides it.
  if (state !== 'ready') wanted = false
  else if (t === 1 && ready) wanted = true
  else if (t < REVEAL.hide) wanted = false
  const duration = still ? REVEAL.fade : REVEAL.charge + REVEAL.bands
  value = MathUtils.clamp(value + ((wanted ? 1 : -1) * delta) / duration, 0, 1)

  // Past Configure the travel stays at 1: off screen the element is hidden at once, so the engine
  // stops drawing, and back on screen shown at once as it was. Only `visible` changes, not the value.
  const box = stage.getBoundingClientRect()
  const onScreen = box.bottom > 0 && box.top < window.innerHeight
  setVisible('#configure', value > 0 && onScreen)
  // No pointer until the ring is all there: its own canvas would take drags in an open band.
  if (stage.inert !== value < 1) stage.inert = value < 1
  // The commands follow the intent, not the value: live as the reveal starts, so a quick Tab finds
  // them, and inert as soon as it turns back, so they never change a ring nobody sees. Inert also
  // hides them (CSS).
  const controls = document.querySelector<HTMLElement>('.configure-controls')
  if (controls && controls.inert !== !wanted) controls.inert = !wanted

  if (meter) meter.textContent += ` · reveal ${value.toFixed(2)}`
  if (value !== painted) {
    painted = value
    paint(stage.style, value, still)
  }
  return value
}

// The element's layer: clip-path to the open rows, a cut line on each edge between an open and a
// covered row (it hides the seam with the particles), and the closing scanline flash. All open, the
// clip is the mask's circle: what it fades out is no longer there for a finger (S-10h).
function paint(style: CSSStyleDeclaration, value: number, still: boolean) {
  const x = bandTime(value)
  const open = rowStarts.map((start) => x > start)
  let clip = 'circle()'
  let cuts = 'none'
  if (still) {
    style.setProperty('--reveal-opacity', String(value))
  } else {
    style.setProperty('--reveal-opacity', '1')
    if (!open.every(Boolean)) {
      const rects: string[] = []
      const lines: string[] = []
      for (let row = 0; row < ROWS; row++) {
        const top = (row / ROWS) * 100
        const bottom = ((row + 1) / ROWS) * 100
        // One polygon for every open row: the rows join along the left edge, which has no area.
        if (open[row]) rects.push(`0 ${top}%, 100% ${top}%, 100% ${bottom}%, 0 ${bottom}%`)
        if (row > 0 && open[row] !== open[row - 1])
          lines.push(
            `transparent calc(${top}% - 1px), var(--reveal-cut) calc(${top}% - 1px) calc(${top}% + 1px), transparent calc(${top}% + 1px)`,
          )
      }
      clip = rects.length ? `polygon(${rects.join(', ')})` : 'inset(0 0 100% 0)'
      if (lines.length) cuts = `linear-gradient(${lines.join(', ')})`
    }
  }
  const flash = still ? 0 : MathUtils.clamp((x - 1 + REVEAL.flash) / REVEAL.flash, 0, 1)
  style.setProperty('--reveal-clip', clip)
  style.setProperty('--reveal-cuts', cuts)
  style.setProperty('--reveal-flash', String(flash < 1 ? Math.sin(Math.PI * flash) : 0))
}

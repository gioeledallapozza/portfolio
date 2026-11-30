// src/configure/product3d.ts
import type { DetailedHTMLProps } from 'react'

// The only code that talks to the <product-3d> web component (A-09): URL, initial levers, import, types.
// The engine's API is not final yet, so a change to it should touch this file and its callers only.

export const PRODUCT_3D_URL = 'https://portfolio-cdn.dallapozza.dev/v0.1.0/assets/product-3d.js'

export const MODEL = 'ring_solitaire'

// The engine's vertical fov for this model (`fovDeg` in its look.json), in degrees: the particles'
// own camera in Home uses it too, before any element exists. Checked against `ready` in development.
export const FOV = 28

// Where the engine's camera looks from at `ready`, as a direction from its target, the origin:
// face-on and level. The particles travel towards it before `ready` (S-10e); checked in development.
export const FRONT: Vec3 = [0, 0, 1]

// The ring as it first appears; Gioele's Blender export for the particles (F-11) is this exact setup,
// at 2 ct so the carat shape key is at its maximum.
export const INITIAL_LEVERS: Record<string, string> = {
  metal: 'gold-18k-yellow',
  gem: 'diamond',
  setting: 'setting-classic-round',
  stone: 'stone-round',
  carat: '2',
}

// No engraving at first; the font is the engine's default, the first one.
export const INITIAL_TEXTS: Record<string, string> = { engraving: '', 'engraving-font': 'Fraunces' }

// As long as the engraving of the live Shopify ring.
export const ENGRAVING_MAX = 15

// One character the engine can engrave: its ALLOWED_CHARACTER (selection.ts), copied because the
// element does not expose it. With any other character in the text it engraves nothing at all.
export const ENGRAVING_CHARACTER =
  /^[\u0020-\u007e\u00a0-\u00ac\u00ae\u00b0-\u00ff\u0152\u0153\u2013\u2014\u2018\u2019\u201a\u201c-\u201e\u2026\u20ac]$/

type Vec3 = [number, number, number]

// Metres and vertical fov in degrees; the target is always the origin.
export interface Product3DCamera {
  position: Vec3
  target: Vec3
  fov: number
}

export interface ReadyDetail {
  camera: Product3DCamera
}

export interface TierDetail {
  tier: 'canvas' | 'poster'
  reason: string
  [key: string]: unknown
}

// Detail of both `invalid` (a lever refused: the 3D stays, with the last valid value) and `error`
// (no 3D at all).
export interface IssueDetail {
  product: string
  element: string
  message: string
}

export interface Product3DElement extends HTMLElement {
  model: string
  levers: Record<string, string>
  texts: Record<string, string>
  visible: boolean
  readonly status: 'loading' | 'ready' | 'poster' | 'error'
  readonly camera: Product3DCamera | null
}

// React 19 maps lowercase `on*` props of a custom element to listeners for the event of the same name.
declare module 'react' {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'product-3d': DetailedHTMLProps<HTMLAttributes<Product3DElement>, Product3DElement> & {
        model?: string
        levers?: Record<string, string>
        texts?: Record<string, string>
        visible?: boolean
        onready?: (event: CustomEvent<ReadyDetail>) => void
        ontier?: (event: CustomEvent<TierDetail>) => void
        oninvalid?: (event: CustomEvent<IssueDetail>) => void
        onerror?: (event: CustomEvent<IssueDetail>) => void
      }
    }
  }
}

let loading: Promise<void> | undefined

// Imports the module once. It must resolve before the tag renders: React 19 passes levers and texts
// as properties only to an element that is already defined, otherwise as attributes.
export function loadProduct3d() {
  loading ??= import(/* @vite-ignore */ PRODUCT_3D_URL).then(() =>
    customElements.whenDefined('product-3d').then(() => undefined),
  )
  return loading
}

// Configure's state for the page (data-configurator): the reveal waits for `ready`, and `fallback`
// (poster, error, or the module never loaded) keeps the particles instead of the 3D.
export type ConfiguratorState = 'loading' | 'ready' | 'fallback'

// Whether the particles are there to reveal the element: RingPoints says so while mounted. Without
// them (canvas down, loader timed out, a piece missing) Product3D shows it by itself (S-10h).
let withParticles = false
const listeners = new Set<() => void>()
export const particles = {
  set(on: boolean) {
    withParticles = on
    listeners.forEach((listener) => listener())
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
  get: () => withParticles,
}

// The element inside `root`: #configure, or #configure-test for the test page.
const find = (root: string) => document.querySelector<Product3DElement>(`${root} product-3d`)

// Shows or hides the element; only on a change, since each set renders the engine again.
export function setVisible(root: string, visible: boolean) {
  const el = find(root)
  if (el && el.visible !== visible) el.visible = visible
}

// The controls' one way in: whole maps of levers or texts, as the element takes them.
export function configure(
  root: string,
  { levers, texts }: { levers?: Record<string, string>; texts?: Record<string, string> },
) {
  const el = find(root)
  if (!el) return
  if (levers) el.levers = levers
  if (texts) el.texts = texts
}

// The element's camera and rect; null until `ready`, then always the camera of `ready` (see the
// debt in ARCHITECTURE).
export function engineView(root: string) {
  const el = find(root)
  if (!el?.camera) return null
  return { camera: el.camera, rect: el.getBoundingClientRect() }
}

// src/sections/Configure.tsx
import '../styles/configure.css'
import '../styles/typed.css'
import { useState, type FocusEvent } from 'react'
import { Controls } from '../configure/Controls'
import type { ConfiguratorState } from '../configure/product3d'
import { Product3D } from '../configure/Product3D'
import { Caret, timeline, Typed, vars } from './Typed'

// Configure (F-12): the text types and rises once in view, the configurator in the middle, its
// commands on the right. data-configurator is the section's one state.

const [title] = timeline([{ text: 'One engine. Any store.', speed: 40, pause: 150 }])
const [live, engine, talk] = [0, 1, 2].map((i) => title.end + 100 + i * 150)

// Tab into Configure keeps the ring's box in view down to its bottom, as the travel wants for its 1:
// short of it the ring hides, and inert would take the focus off the commands or Tab would skip
// them. The focus scrolls only after this event, and only if needed: placed here, it does not.
// Keyboard only: under a click the page would move between press and release, and lose the click.
function keepStage(event: FocusEvent) {
  const stage = document.querySelector('.configure-stage')
  if (!stage || !(event.target as Element).matches(':focus-visible')) return
  const y = window.scrollY
  const height = document.documentElement.clientHeight
  const { top } = (event.target as Element).getBoundingClientRect()
  // Up to the focused element only if it is above the screen, as the focus would, never past the box.
  const to = Math.max(
    y + stage.getBoundingClientRect().bottom - height,
    top < 0 ? y + top - height / 2 : y,
  )
  if (Math.abs(to - y) >= 1) window.scrollTo({ top: Math.ceil(to), behavior: 'instant' })
}

// Configure section content.
export function Configure() {
  const [state, setState] = useState<ConfiguratorState>('loading')
  return (
    <div className="configure-body" data-configurator={state} onFocus={keepStage}>
      <div className="configure-text">
        <h2>
          <Typed {...title} />
          <Caret at={title.end} until={talk + 600} />
        </h2>
        <p className="rise" style={vars({ at: live })}>
          This ring runs live on my own 3D engine, right in your browser.
        </p>
        <p className="rise" style={vars({ at: engine })}>
          The same engine powers a Shopify product page. Moving it to another platform takes one
          small adapter, not a new 3D build. Every option is data: a new product is a new model,
          never new code.
        </p>
        <a className="configure-talk rise" style={vars({ at: talk })} href="#contact">
          Want this for your products? Let&apos;s talk <span aria-hidden="true">→</span>
        </a>
      </div>
      <div className="configure-ring">
        {/* Inert until the reveal shows the ring (reveal.ts): no pointer through an open band. */}
        <div className="configure-stage" data-particles="configure" inert>
          <Product3D onState={setState} />
        </div>
      </div>
      {state === 'fallback' ? (
        <p className="configure-fallback">
          Live 3D isn&apos;t available on this device. See the ring in action in{' '}
          <a href="#work">
            Shopify Ring Configurator <span aria-hidden="true">↓</span>
          </a>
        </p>
      ) : (
        <Controls />
      )}
    </div>
  )
}

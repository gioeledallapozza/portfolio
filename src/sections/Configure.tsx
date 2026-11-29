// src/sections/Configure.tsx
import '../styles/configure.css'
import '../styles/typed.css'
import { useState } from 'react'
import type { ConfiguratorState } from '../configure/product3d'
import { Product3D } from '../configure/Product3D'
import { Caret, timeline, Typed } from './Typed'

// Configure (F-12): the title types once in view, then text, the configurator and its commands in
// three columns; text and commands come in S-10g. data-configurator is the section's one state.

const [title] = timeline([{ text: 'Configure', speed: 60, pause: 150 }])

// Configure section content.
export function Configure() {
  const [state, setState] = useState<ConfiguratorState>('loading')
  return (
    <>
      <h2>
        <Typed {...title} />
        <Caret at={title.end} until={title.end + 700} />
      </h2>
      <div className="configure-body" data-configurator={state}>
        <div className="configure-text" />
        <div className="configure-stage" data-particles="configure">
          <Product3D onState={setState} />
        </div>
        <div className="configure-controls" />
      </div>
    </>
  )
}

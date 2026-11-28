// src/sections/Configure.tsx
import '../styles/configure.css'
import '../styles/typed.css'
import { Product3D } from '../configure/Product3D'
import { Caret, timeline, Typed } from './Typed'

// Configure (F-12): the title types once in view, then text, the configurator and its commands in
// three columns; text and commands come in S-10g.

const [title] = timeline([{ text: 'Configure', speed: 60, pause: 150 }])

// Configure section content.
export function Configure() {
  return (
    <>
      <h2>
        <Typed {...title} />
        <Caret at={title.end} until={title.end + 700} />
      </h2>
      <div className="configure-body">
        <div className="configure-text" />
        <div className="configure-stage" data-particles="configure">
          <Product3D />
        </div>
        <div className="configure-controls" />
      </div>
    </>
  )
}

// src/configure/Controls.tsx
import { useState, type CSSProperties } from 'react'
import { vars } from '../sections/Typed'
import {
  configure,
  ENGRAVING_CHARACTER,
  ENGRAVING_MAX,
  INITIAL_LEVERS,
  INITIAL_TEXTS,
} from './product3d'

// Configure's commands (F-12): native radios and a text field, each change written to the element.
// Here and not in the section, since the options are the engine's ids.

type Levers = Record<string, string>

// One choice: its name, the levers it sets together, and the token of its swatch, if it has one.
interface Option {
  label: string
  levers: Levers
  swatch?: string
}

const capital = (id: string) => id[0].toUpperCase() + id.slice(1)

const GROUPS: { legend: string; name: string; swatch?: 'metal' | 'gem'; options: Option[] }[] = [
  {
    legend: 'Metal (18k)',
    name: 'metal',
    swatch: 'metal',
    options: [
      { label: 'Yellow gold', levers: { metal: 'gold-18k-yellow' }, swatch: 'gold-yellow' },
      { label: 'Rose gold', levers: { metal: 'gold-18k-rose' }, swatch: 'gold-rose' },
      { label: 'White gold', levers: { metal: 'gold-18k-white' }, swatch: 'gold-white' },
    ],
  },
  {
    legend: 'Gem',
    name: 'gem',
    swatch: 'gem',
    options: ['diamond', 'ruby', 'sapphire', 'emerald'].map((gem) => ({
      label: capital(gem),
      levers: { gem },
      swatch: gem,
    })),
  },
  // Setting and stone change together, so the stone always fits its setting; no rail setting here.
  {
    legend: 'Shape',
    name: 'shape',
    options: ['round', 'pear'].map((shape) => ({
      label: capital(shape),
      levers: { setting: `setting-classic-${shape}`, stone: `stone-${shape}` },
    })),
  },
  {
    legend: 'Carat',
    name: 'carat',
    options: ['0.5', '1', '1.5', '2'].map((value) => ({ label: value, levers: { carat: value } })),
  },
]

const FONTS = [
  { label: 'Fraunces', font: 'Fraunces' },
  { label: 'Allura', font: 'Allura' },
  { label: 'Great Vibes', font: 'GreatVibes' },
]

// A beat between blocks as they rise, as in Contact.
const at = (block: number) => vars({ at: block * 100 })

// One native radio inside its label, with its swatch if it has one.
function Choice({
  name,
  label,
  swatch,
  checked,
  onChange,
}: Omit<Option, 'levers'> & { name: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="configure-choice">
      <input type="radio" name={name} checked={checked} onChange={onChange} />
      {swatch && (
        <span
          className="configure-swatch"
          style={{ '--swatch': `var(--swatch-${swatch})` } as CSSProperties}
        />
      )}
      <span>{label}</span>
    </label>
  )
}

// The commands, inert and hidden until the reveal shows the real ring (reveal.ts).
export function Controls() {
  const [levers, setLevers] = useState(INITIAL_LEVERS)
  const [texts, setTexts] = useState(INITIAL_TEXTS)
  const change = (next: { levers?: Levers; texts?: Levers }) => {
    if (next.levers) setLevers(next.levers)
    if (next.texts) setTexts(next.texts)
    configure('#configure', next)
  }

  return (
    <div className="configure-controls" inert>
      {GROUPS.map(({ legend, name, swatch, options }, i) => (
        <fieldset key={name} className="rise" data-swatch={swatch} style={at(i)}>
          <legend>{legend}</legend>
          {options.map((option) => (
            <Choice
              key={option.label}
              name={name}
              label={option.label}
              swatch={option.swatch}
              checked={Object.entries(option.levers).every(([key, value]) => levers[key] === value)}
              onChange={() => change({ levers: { ...levers, ...option.levers } })}
            />
          ))}
        </fieldset>
      ))}
      <div className="configure-engraving rise" style={at(GROUPS.length)}>
        <label htmlFor="engraving">Engraving</label>
        <input
          id="engraving"
          type="text"
          value={texts.engraving}
          maxLength={ENGRAVING_MAX}
          autoComplete="off"
          spellCheck={false}
          aria-describedby="engraving-hint"
          // Characters the engine cannot engrave never reach the field: it shows what gets engraved.
          onChange={(e) => {
            const text = [...e.target.value].filter((c) => ENGRAVING_CHARACTER.test(c)).join('')
            change({ texts: { ...texts, engraving: text } })
          }}
        />
        <p id="engraving-hint">Letters, numbers and punctuation, up to {ENGRAVING_MAX}.</p>
      </div>
      <fieldset className="rise" style={at(GROUPS.length + 1)}>
        <legend>Font</legend>
        {FONTS.map(({ label, font }) => (
          <Choice
            key={font}
            name="engraving-font"
            label={label}
            checked={texts['engraving-font'] === font}
            onChange={() => change({ texts: { ...texts, 'engraving-font': font } })}
          />
        ))}
      </fieldset>
      <p className="configure-hint rise" style={at(GROUPS.length + 2)}>
        Rotate the ring to see the engraving.
      </p>
    </div>
  )
}

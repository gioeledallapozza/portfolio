// src/loader/phases.ts
// What the loader waits for (F-05): weighted phases, added by whatever loads something. Add a phase
// before the loader's first frame (at module load), or the real share would have to go back.

const phases: { name: string; weight: number; fraction: number }[] = []

// One thing to load: report how much of it is done, or skip it when there is nothing to wait for.
export interface Phase {
  report: (fraction: number) => void
  skip: () => void
}

// Adds a phase worth `weight` against the others; the name is for the diagnostics panel (N-12).
export function addPhase(name: string, weight: number): Phase {
  const phase = { name, weight, fraction: 0 }
  phases.push(phase)
  return {
    report: (fraction) => {
      phase.fraction = Math.max(phase.fraction, Math.min(fraction, 1))
    },
    skip: () => {
      phase.weight = 0
    },
  }
}

// Share of the weighted work done, 0…1.
export function loadedShare() {
  const total = phases.reduce((sum, { weight }) => sum + weight, 0)
  const done = phases.reduce((sum, { weight, fraction }) => sum + weight * fraction, 0)
  return total > 0 ? done / total : 1
}

// Each phase as it stands, for the diagnostics panel (N-12).
export const listPhases = () => phases.map((phase) => ({ ...phase }))

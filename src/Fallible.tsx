// src/Fallible.tsx
import { Component, type ReactNode } from 'react'

// Error boundary for what may fail to load (N-03): without it React unmounts the whole page on a
// missing chunk, model or image. Here the failed part renders nothing and the rest stays.

interface FallibleProps {
  children: ReactNode
  onError: (error: unknown) => void
}

// Its children, or nothing once they have thrown.
export class Fallible extends Component<FallibleProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    this.props.onError(error)
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

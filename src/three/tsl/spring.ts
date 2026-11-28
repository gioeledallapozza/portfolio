// src/three/tsl/spring.ts
import type { Node } from 'three/webgpu'

// A damped spring in pure TSL, for state a compute pass keeps from frame to frame.

// One step of `dt` seconds toward `target`: the pull grows with the distance (stiffness) and the
// brake with the speed (damping). Semi-implicit Euler: the new speed moves the value, which keeps
// it stable at these step sizes. Both results are variables, so writing one back into a buffer
// does not change the other; call it inside a Fn.
export function springStep(
  value: Node<'vec3'>,
  velocity: Node<'vec3'>,
  target: Node<'vec3'>,
  stiffness: Node<'float'>,
  damping: Node<'float'>,
  dt: Node<'float'>,
) {
  const acceleration = target.sub(value).mul(stiffness).sub(velocity.mul(damping))
  const nextVelocity = velocity.add(acceleration.mul(dt)).toVar()
  return { velocity: nextVelocity, value: value.add(nextVelocity.mul(dt)).toVar() }
}

// src/yield.ts

// scheduler.yield where the browser lacks it (Safari), for the whole page: three inside
// <product-3d> picks it up too, but the engine must not count on it (F-05).

// Without it three yields to a frame at every step of compileAsync, and on an iPhone Work's compile
// outlasted the loader's limit. A message comes back within the same frame, as in Chrome.
const page = globalThis as unknown as { scheduler?: { yield?: () => Promise<void> } }
if (!page.scheduler?.yield) {
  const channel = new MessageChannel()
  const waiting: (() => void)[] = []
  channel.port1.onmessage = () => waiting.shift()?.()
  page.scheduler ??= {}
  page.scheduler.yield = () =>
    new Promise<void>((resolve) => {
      waiting.push(resolve)
      channel.port2.postMessage(null)
    })
}

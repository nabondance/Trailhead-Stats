import * as core from '@actions/core'
import { ensureProxy } from './getStats.js'

// Everything `load` does must fit in it. Mutable so tests do not wait.
const optionalConfig = { timeoutMs: 4000 }

// For data that the card can do without, from a service that is not the
// Trailhead profile: one short attempt, and null with a warning when it fails.
// It never throws, so it never stops the run. `load` gets a signal that aborts
// on the timeout and when `signal`, the one of the run, does.
async function fetchOptional(label, load, signal) {
  const controller = new AbortController()
  const { timeoutMs } = optionalConfig
  const timer = setTimeout(
    () => controller.abort(new Error(`no answer within ${timeoutMs} ms`)),
    timeoutMs
  )
  const cancel = () => controller.abort(signal.reason)
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    signal?.throwIfAborted()
    ensureProxy()
    return await load(controller.signal)
  } catch (error) {
    // Once the run has failed, only its own error matters.
    if (!signal?.aborted) {
      const reason = error?.cause?.message ?? error?.message ?? error
      core.warning(`${label} could not be read, it is not shown: ${reason}`)
    }
    return null
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}

export { fetchOptional, optionalConfig }

import * as core from '@actions/core'
import { ensureProxy } from './getStats.js'

// Everything `load` does must fit in it. Mutable so tests do not wait.
const optionalConfig = { timeoutMs: 4000 }

// For data that the card can do without, from a service that is not the
// Trailhead profile: one short attempt, and null when it fails, reported through
// `log`. It never throws, so it never stops the run. `load` gets a signal that
// aborts on the timeout and when `signal`, the one of the run, does.
async function fetchOptional(label, load, signal, log = core.warning) {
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
      // On one line: the runner reads a line of core.info that starts with `::`
      // as a command, and this text can come from the service.
      const line = String(reason).replace(/\s+/g, ' ')
      log(`${label} could not be read, it is not shown: ${line}`)
    }
    return null
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
    // Drops a response that was not read: its connection would keep Node, and
    // so the step, running.
    controller.abort()
  }
}

// Whether this run draws an optional line. The compact card has a fixed content,
// and the `stats` output only holds Trailhead data.
function isDrawn(show, { displayType, cardLayout }) {
  if (show !== 'visible') return false
  return (
    displayType === 'text' ||
    (displayType === 'card' && cardLayout !== 'compact')
  )
}

// The answers expected here weigh a few KB.
const MAX_BYTES = 100000

// The body of a response, read up to a limit.
async function readBody(response) {
  const chunks = []
  let size = 0
  for await (const chunk of response.body ?? []) {
    size += chunk.length
    if (size > MAX_BYTES) throw new Error('the answer is too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

const readJson = async response => JSON.parse(await readBody(response))

export { fetchOptional, isDrawn, optionalConfig, readBody, readJson }

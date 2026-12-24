/**
 * fetchOptional over a real server: an answer that is not read must not keep the
 * process running.
 */
import http from 'node:http'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as core from '@actions/core'
import { fetchOptional, optionalConfig } from '../src/optionalFetch.js'

vi.mock('@actions/core')

const { timeoutMs } = optionalConfig
let server, url, closed, wasAsked

beforeEach(async () => {
  vi.clearAllMocks()
  // Starts an answer and never ends it.
  let onClose
  wasAsked = false
  closed = new Promise(resolve => {
    onClose = resolve
  })
  server = http.createServer((_request, response) => {
    wasAsked = true
    response.on('close', onClose)
    response.writeHead(404)
    response.write('x')
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  url = `http://127.0.0.1:${server.address().port}`
})
afterEach(() => {
  optionalConfig.timeoutMs = timeoutMs
  server.closeAllConnections()
  server.close()
})

it('closes the connection of an answer that was not read', async () => {
  const result = await fetchOptional('It', async signal => {
    const response = await fetch(url, { signal })
    return response.status
  })

  expect(result).toBe(404)
  await closed
  expect(core.warning).not.toHaveBeenCalled()
})

it('gives up when the body never ends', async () => {
  optionalConfig.timeoutMs = 50

  const result = await fetchOptional('It', async signal => {
    const response = await fetch(url, { signal })
    return response.text()
  })

  expect(result).toBeNull()
  // On a busy machine, it can give up before the server gets the request.
  if (wasAsked) await closed
  expect(core.warning).toHaveBeenCalledWith(
    'It could not be read, it is not shown: no answer within 50 ms'
  )
})

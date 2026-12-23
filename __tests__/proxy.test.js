import { afterEach, describe, expect, it, vi } from 'vitest'
vi.mock('@actions/core')
import http from 'node:http'
import net from 'node:net'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import * as core from '@actions/core'
import { configureProxy } from '../src/getStats.js'

const GET_STATS = path.join(import.meta.dirname, '..', 'src', 'getStats.js')

afterEach(() => {
  vi.restoreAllMocks()
})

describe('configureProxy', () => {
  // Mocked: the real call would change this process's global dispatcher.
  const spy = () =>
    vi.spyOn(http, 'setGlobalProxyFromEnv').mockReturnValue(() => {})

  it('applies HTTPS_PROXY and NO_PROXY', () => {
    const setProxy = spy()

    expect(
      configureProxy({
        HTTPS_PROXY: 'http://proxy:3128',
        NO_PROXY: 'internal.example.com'
      })
    ).toBe(true)
    expect(setProxy).toHaveBeenCalledWith({
      HTTPS_PROXY: 'http://proxy:3128',
      NO_PROXY: 'internal.example.com'
    })
  })

  it('prefers the lowercase variables, like Node and curl', () => {
    const setProxy = spy()

    configureProxy({
      HTTPS_PROXY: 'http://upper:3128',
      https_proxy: 'http://lower:3128',
      NO_PROXY: 'upper',
      no_proxy: 'lower'
    })
    expect(setProxy).toHaveBeenCalledWith({
      HTTPS_PROXY: 'http://lower:3128',
      NO_PROXY: 'lower'
    })
  })

  it.each([
    ['no proxy variable', {}],
    ['only HTTP_PROXY', { HTTP_PROXY: 'http://proxy:3128' }],
    [
      'NODE_USE_ENV_PROXY already on',
      { HTTPS_PROXY: 'http://proxy:3128', NODE_USE_ENV_PROXY: '1' }
    ]
  ])('does nothing with %s', (_label, env) => {
    const setProxy = spy()

    expect(configureProxy(env)).toBe(false)
    expect(setProxy).not.toHaveBeenCalled()
  })

  it('warns when this Node cannot apply a proxy to fetch', () => {
    const original = http.setGlobalProxyFromEnv
    http.setGlobalProxyFromEnv = undefined
    try {
      expect(configureProxy({ HTTPS_PROXY: 'http://proxy:3128' })).toBe(false)
    } finally {
      http.setGlobalProxyFromEnv = original
    }
    expect(core.warning).toHaveBeenCalledWith(
      expect.stringContaining('Node 24.14.0 or later is needed')
    )
  })
})

// End to end, in a child process so the global dispatcher of this one is left
// alone: a local proxy records the CONNECT and refuses it, so nothing leaves
// the machine.
const itWithProxySupport =
  typeof http.setGlobalProxyFromEnv === 'function' ? it : it.skip

itWithProxySupport(
  'sends Trailhead requests through HTTPS_PROXY and leaves the http agent alone',
  async () => {
    const connects = []
    const proxy = net.createServer(socket => {
      socket.once('data', chunk => {
        connects.push(chunk.toString().split('\r\n')[0])
        socket.end('HTTP/1.1 403 Forbidden\r\n\r\n')
      })
    })
    await new Promise(resolve => proxy.listen(0, '127.0.0.1', resolve))

    const env = { ...process.env }
    for (const name of [
      'http_proxy',
      'https_proxy',
      'no_proxy',
      'HTTP_PROXY',
      'NO_PROXY',
      'NODE_USE_ENV_PROXY'
    ]) {
      delete env[name]
    }
    env.HTTPS_PROXY = `http://127.0.0.1:${proxy.address().port}`

    const script = `
      import http from 'node:http'
      import { pathToFileURL } from 'node:url'
      const before = http.globalAgent
      const stats = await import(pathToFileURL(process.argv[1]))
      stats.retryConfig.delaysMs = [0, 0]
      stats.fetchTrailblazerRankInfo('user').then(
        () => console.log(JSON.stringify({ error: null })),
        error => console.log(JSON.stringify({
          error: error.message,
          httpAgentUnchanged: http.globalAgent === before
        }))
      )`
    try {
      const { stdout } = await promisify(execFile)(
        process.execPath,
        ['--input-type=module', '-e', script, GET_STATS],
        { env, timeout: 20000 }
      )
      const result = JSON.parse(stdout.trim().split('\n').pop())

      expect(result.error).toContain('after 3 attempts: request failed')
      expect(result.httpAgentUnchanged).toBe(true)
      expect(connects).toEqual(
        Array(3).fill('CONNECT profile.api.trailhead.com:443 HTTP/1.1')
      )
    } finally {
      proxy.close()
    }
  },
  30000
)

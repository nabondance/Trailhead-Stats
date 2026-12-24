import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as core from '@actions/core'
import { cardSvg, collectImages, svgHtml } from '../src/cardSvg.js'

vi.mock('@actions/core')

const PNG = 'https://res.cloudinary.com/a.png'
const SVG = 'https://res.cloudinary.com/b.svg'

function response(url, { type = 'image/png', body = 'png', ...options } = {}) {
  const request = {
    url: () => url,
    resourceType: () => options.resourceType ?? 'image',
    redirectChain: () => (options.from ? [{ url: () => options.from }] : [])
  }
  return {
    request: () => request,
    status: () => options.status ?? 200,
    headers: () => (type ? { 'content-type': type } : {}),
    buffer: options.buffer ?? (async () => Buffer.from(body))
  }
}

async function collect(...responses) {
  const on = vi.fn()
  const images = collectImages({ on })
  const [event, listener] = on.mock.calls[0]
  expect(event).toBe('response')
  responses.forEach(listener)
  return images()
}

const icon = (src, options) => ({
  src,
  width: 100,
  height: 100,
  naturalWidth: 400,
  naturalHeight: 400,
  cover: false,
  filter: 'none',
  opacity: 1,
  ...options
})

const WEBP = 'data:image/webp;base64,V0VCUA=='
const dataUri = ({ type, base64 }) => `data:${type};base64,${base64}`

const image = (text, type = 'image/png') => ({
  type,
  base64: Buffer.from(text).toString('base64')
})

// A browser whose card page and encoder page answer like the real ones. Gives
// what was asked to them.
function fakeBrowser(
  icons,
  { webp = () => 'V0VCUA==', glows = [], markup, readable } = {}
) {
  const asked = { batches: [], lights: [], uris: undefined }
  const encoder = {
    evaluate: vi.fn(async (task, argument) => {
      if (task.name === 'isReadableSvg') {
        asked.checked = argument
        return readable ?? true
      }
      if (task.name === 'encodeGlow') {
        asked.lights.push(argument)
        return `light ${asked.lights.length}`
      }
      asked.batches.push(argument)
      return argument.map(webp)
    }),
    close: vi.fn()
  }
  const card = {
    evaluate: vi.fn(async (task, uris, drawnGlows) => {
      if (task.name === 'measureCard') return { icons, glows }
      asked.uris = uris
      asked.glows = drawnGlows
      return markup ?? '<svg/>'
    })
  }
  return { browser: { newPage: async () => encoder }, card, encoder, asked }
}

describe('svgHtml', () => {
  it('lays the card out as the SVG does', () => {
    const html = svgHtml('<html><head></head><body>$& </head></body></html>')
    expect(html).toMatch(/^<!DOCTYPE html><html><head><style>/)
    expect(html).toContain('</style></head><body>$& </head></body></html>')
  })
})

describe('collectImages', () => {
  it('keeps the images under the address the card gives', async () => {
    const images = await collect(
      response(PNG, { type: 'image/png; charset=binary' }),
      response('https://res.cloudinary.com/final.png', {
        from: 'https://a.salesforce.com/first.png#top',
        type: undefined
      }),
      // A browser shows this one too.
      response(SVG, { status: 404 })
    )
    expect([...images]).toEqual([
      [PNG, image('png')],
      ['https://a.salesforce.com/first.png', image('png')],
      [SVG, image('png')]
    ])
  })

  it('leaves out what is not a loaded image', async () => {
    const images = await collect(
      response(PNG, { status: 302 }),
      response(SVG, { resourceType: 'font' }),
      response('data:image/png;base64,AAAA'),
      response('https://res.cloudinary.com/gone.png', {
        buffer: async () => {
          throw new Error('page closed')
        }
      })
    )
    expect(images.size).toBe(0)
    expect(core.debug).toHaveBeenCalledWith('Card image: page closed')
  })
})

describe('cardSvg', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each([
    ['twice the size it is shown at', {}, [200, 200]],
    [
      'its own size when it is small',
      { naturalWidth: 50, naturalHeight: 150 },
      [50, 150]
    ],
    [
      'the size that fits',
      { naturalWidth: 800, naturalHeight: 400 },
      [200, 100]
    ],
    [
      'the size that covers',
      { naturalWidth: 800, naturalHeight: 400, cover: true },
      [400, 200]
    ],
    [
      'the largest size that Safari shows',
      { width: 200, height: 200, naturalWidth: 900, naturalHeight: 900 },
      [346, 346]
    ],
    ['one pixel at least', { naturalWidth: 9000, naturalHeight: 4 }, [200, 1]]
  ])('encodes an icon at %s', async (_label, options, [width, height]) => {
    const { browser, card, asked } = fakeBrowser([icon(PNG, options)])
    await cardSvg(browser, card, new Map([[PNG, image('long original')]]))
    expect(asked.batches).toEqual([
      [
        {
          uri: dataUri(image('long original')),
          width,
          height,
          filter: 'none',
          opacity: 1
        }
      ]
    ])
    expect(asked.uris).toEqual([WEBP])
  })

  it('embeds an icon once, at its largest size', async () => {
    const { browser, card, asked } = fakeBrowser([
      icon(PNG, { width: 64, height: 64 }),
      icon(PNG),
      icon(PNG, { width: 20, height: 20 })
    ])
    await cardSvg(browser, card, new Map([[PNG, image('long original')]]))
    expect(asked.batches.flat()).toHaveLength(1)
    expect(asked.batches[0][0].width).toBe(200)
    expect(asked.uris).toEqual([WEBP, WEBP, WEBP])
  })

  it('draws the effects of an icon in it, apart from the plain one', async () => {
    const embedded = 'data:image/svg+xml,%3Csvg/%3E'
    const { browser, card, asked } = fakeBrowser(
      [
        icon(PNG, { naturalWidth: 300, naturalHeight: 300 }),
        icon(PNG, { opacity: 0.5 }),
        icon(SVG, { filter: 'grayscale(1)' }),
        icon(embedded, { opacity: 0.5 })
      ],
      { webp: ({ opacity, filter }) => `${opacity} ${filter}`.padEnd(99) }
    )
    const images = new Map([
      [PNG, image('png')],
      [SVG, image('<svg/>', 'image/svg+xml')]
    ])
    await cardSvg(browser, card, images)
    expect(asked.batches.flat()).toHaveLength(4)
    expect(asked.uris.map(uri => uri.trim())).toEqual([
      dataUri(image('png')),
      'data:image/webp;base64,0.5 none',
      'data:image/webp;base64,1 grayscale(1)',
      'data:image/webp;base64,0.5 none'
    ])
  })

  it('draws the lights around the icons that are in the file', async () => {
    const place = { x: 0, y: 0, width: 100, height: 100 }
    const { browser, card, asked } = fakeBrowser([icon(PNG), icon('')], {
      glows: [
        {
          index: 7,
          lights: [{ color: 'red', radius: 4 }],
          parts: [
            { ...place, icon: 0 },
            { ...place, icon: 1 },
            { ...place, uri: 'data:tile' }
          ]
        }
      ]
    })
    await cardSvg(browser, card, new Map([[PNG, image('long original')]]))
    expect(asked.lights).toEqual([
      {
        lights: [{ color: 'red', radius: 4 }],
        parts: [
          { ...place, uri: WEBP },
          { ...place, uri: 'data:tile' }
        ]
      }
    ])
    expect(asked.glows).toEqual([{ index: 7, background: 'light 1' }])
  })

  it('keeps an image that is lighter, or an SVG', async () => {
    const embedded = 'data:image/svg+xml,%3Csvg/%3E'
    const { browser, card, asked } = fakeBrowser(
      [
        icon(`${PNG}#top`, { naturalWidth: 300, naturalHeight: 300 }),
        icon(SVG),
        icon(embedded)
      ],
      { webp: () => 'x'.repeat(100) }
    )
    const images = new Map([
      [PNG, image('png')],
      [SVG, image('<svg/>', 'image/svg+xml')]
    ])
    await cardSvg(browser, card, images)
    expect(asked.batches.flat()).toHaveLength(1)
    expect(asked.uris).toEqual([
      dataUri(image('png')),
      dataUri(image('<svg/>', 'image/svg+xml')),
      embedded
    ])
  })

  it('encodes an embedded image that is not an SVG', async () => {
    const { browser, card, asked } = fakeBrowser([icon('data:image/png,a')])
    await cardSvg(browser, card, new Map())
    expect(asked.batches[0][0].uri).toBe('data:image/png,a')
    expect(asked.uris).toEqual([WEBP])
  })

  it('keeps no large image, which Safari would not show', async () => {
    const { browser, card, asked } = fakeBrowser([icon(PNG)], {
      webp: () => 'x'.repeat(100)
    })
    await cardSvg(browser, card, new Map([[PNG, image('png')]]))
    expect(asked.uris).toEqual([`data:image/webp;base64,${'x'.repeat(100)}`])
  })

  it('never writes a type that is not an image', async () => {
    const { browser, card, asked } = fakeBrowser([icon(PNG)])
    const images = new Map([[PNG, image('ok', 'text/html"><script>')]])
    await cardSvg(browser, card, images)
    expect(asked.uris).toEqual([WEBP])
  })

  it.each([
    ['encoded', new Map([[PNG, image('broken', 'text/html')]])],
    ['captured', new Map()]
  ])('throws when a visible icon cannot be %s', async (_label, images) => {
    const { browser, card, encoder, asked } = fakeBrowser(
      [icon(PNG), icon(PNG)],
      { webp: () => null }
    )
    await expect(cardSvg(browser, card, images)).rejects.toThrow(
      'Card icons that could not be embedded: 1'
    )
    expect(asked.uris).toBeUndefined()
    expect(encoder.close).toHaveBeenCalledTimes(1)
  })

  it('says how many icons did not load, once each', async () => {
    const notLoaded = icon(PNG, { naturalWidth: 0, naturalHeight: 0 })
    const { browser, card, asked } = fakeBrowser([
      notLoaded,
      notLoaded,
      { ...notLoaded, src: SVG },
      icon('')
    ])
    await cardSvg(browser, card, new Map())
    expect(asked.uris).toEqual([undefined, undefined, undefined, undefined])
    expect(core.warning).toHaveBeenCalledExactlyOnceWith(
      'Card icons that did not load: 2'
    )
  })

  it('sends hundreds of icons in batches', async () => {
    const sources = Array.from({ length: 120 }, (_, i) => `${PNG}?${i}`)
    const { browser, card, asked } = fakeBrowser(
      sources.map(source => icon(source))
    )
    const images = new Map(sources.map(source => [source, image('original')]))
    await cardSvg(browser, card, images)
    expect(asked.batches.map(batch => batch.length)).toEqual([50, 50, 20])
    expect(asked.uris).toHaveLength(120)
    expect(core.warning).not.toHaveBeenCalled()
  })

  it('removes the characters that XML does not allow', async () => {
    const { browser, card, encoder, asked } = fakeBrowser([], {
      markup: '<svg>a\u0000\u0008b\ud800\uffff\tc\n</svg>'
    })
    const svg = await cardSvg(browser, card, new Map())
    expect(svg).toBe('<svg>ab\ufffd\tc\n</svg>')
    expect(asked.checked).toBe(svg)
    expect(encoder.close).toHaveBeenCalledTimes(1)
  })

  it('throws when the SVG cannot be shown, and closes its page', async () => {
    const { browser, card, encoder } = fakeBrowser([], { readable: false })
    await expect(cardSvg(browser, card, new Map())).rejects.toThrow(
      'The SVG card is not a readable image'
    )
    expect(encoder.close).toHaveBeenCalledTimes(1)
  })
})

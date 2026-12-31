import fs from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'

const ENTRY = path.resolve(import.meta.dirname, '../src/card/html.js')
// Also used by the configurator.
const RULES = path.resolve(import.meta.dirname, '../src/inputRules.js')
const DATA = path.resolve(import.meta.dirname, '../src/prepareData.js')

// Every module the entry loads, with the specifiers each one imports.
function importGraph(entry) {
  const graph = new Map()
  const queue = [entry]
  while (queue.length > 0) {
    const file = queue.pop()
    if (graph.has(file)) continue
    const source = fs.readFileSync(file, 'utf8')
    const specifiers = [
      ...source.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)
    ].map(match => match[1])
    graph.set(file, specifiers)
    for (const specifier of specifiers) {
      if (specifier.startsWith('.')) {
        queue.push(path.resolve(path.dirname(file), specifier))
      }
    }
  }
  return graph
}

// The card HTML must also run in a browser, for the visual configurator.
describe('card HTML modules', () => {
  const graph = new Map(
    [ENTRY, RULES, DATA].flatMap(file => [...importGraph(file)])
  )

  it('follows the imports down to the sections', () => {
    const names = [...graph.keys()].map(file => path.basename(file))
    expect(names).toEqual(
      expect.arrayContaining(['stamps.js', 'display.js', 'cardCss.js'])
    )
  })

  it.each([...graph])('%s only imports relative modules', (file, imports) => {
    expect(imports.filter(name => !name.startsWith('.'))).toEqual([])
    expect(fs.readFileSync(file, 'utf8')).not.toMatch(
      /\b(process|Buffer|require|__dirname)\b\s*[.([]/
    )
  })
})

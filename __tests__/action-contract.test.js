import { describe, expect, it } from 'vitest'
import {
  checkContract,
  checkGuide,
  parseSourceInputs,
  readGuide
} from '../scripts/agent/action-contract.js'
import { readActionInputs } from '../scripts/agent/lib/action-yml.js'

describe('action-contract source parsing', () => {
  it.each([
    [`core.getInput('name', { required: true })`, true],
    [`core.getInput('name', { required: false })`, false],
    [`core.getInput(\n  'name',\n  {\n    required: true\n  }\n)`, true],
    [`core.getInput('name', { trimWhitespace: false, required: true })`, true],
    [`core.getInput('name')`, false],
    [`core.getInput('name', { trimWhitespace: false })`, false],
    [`core.getBooleanInput('name')`, false],
    [`core.getBooleanInput('name', { required: true })`, true],
    [`core.getMultilineInput('name')`, false]
  ])('reads %s', (source, required) => {
    const { inputs } = parseSourceInputs(source)
    expect(inputs.get('name')).toBe(required)
  })

  it('treats boolean readers as validated', () => {
    const { validated } = parseSourceInputs(`core.getBooleanInput('flag')`)
    expect(validated.has('flag')).toBe(true)
  })

  it('requires a validator for other readers', () => {
    const plain = parseSourceInputs(`core.getInput('flag')`)
    expect(plain.validated.has('flag')).toBe(false)

    const checked = parseSourceInputs(
      `core.getInput('flag')\nvalidateStringField(this.flag, 'flag')`
    )
    expect(checked.validated.has('flag')).toBe(true)
  })
})

describe('action-contract AI setup guide', () => {
  const action = readActionInputs()
  const guide = readGuide()

  // Edits one row of the real guide, and fails if the edit changes nothing.
  function editRow(name, from, to) {
    const row = guide.split('\n').find(line => line.startsWith(`| \`${name}\``))
    const edited = row.replace(from, to)
    expect(edited).not.toBe(row)
    return guide.replace(row, edited)
  }

  it('accepts the real files', () => {
    expect(checkContract().problems).toEqual([])
  })

  it('reads multi-line descriptions of action.yml', () => {
    expect(action.get('show-skill-theme').description).toContain(
      'default|olympic|halloween|winter|spring|summer|rank'
    )
  })

  it('reports a missing input', () => {
    const row = guide.split('\n').find(line => line.startsWith('| `branch`'))
    expect(checkGuide(action, guide.replace(`${row}\n`, ''))).toEqual([
      'branch: missing from the guide table'
    ])
  })

  it('reports an extra input', () => {
    const edited = guide.replace(
      '| `trailhead-username`',
      '| `no-commit` | no | `false` | boolean | Gone. |\n| `trailhead-username`'
    )
    expect(checkGuide(action, edited)).toEqual([
      'no-commit: in the guide, not in action.yml'
    ])
  })

  it('reports a wrong default', () => {
    const edited = editRow('card-path', '`images`', '`img`')
    expect(checkGuide(action, edited)).toEqual([
      "card-path: default is 'images' in action.yml, 'img' in the guide"
    ])
  })

  it('reports a wrong required flag', () => {
    const edited = editRow('trailhead-username', '| yes ', '| no  ')
    expect(checkGuide(action, edited)).toEqual([
      "trailhead-username: required is 'yes' in action.yml, 'no' in the guide"
    ])
  })

  it.each([
    ['a wrong', '`html`', '`pdf`', 'md|pdf'],
    ['a missing', ', `html`', '', 'md'],
    ['an extra', '`html`', '`html`, `txt`', 'md|html|txt']
  ])('reports %s allowed value', (_, from, to, listed) => {
    expect(checkGuide(action, editRow('file-format', from, to))).toEqual([
      `file-format: allowed values are 'md|html' in action.yml, '${listed}' in the guide`
    ])
  })

  it('reports every input when the table is gone', () => {
    expect(checkGuide(action, '# Guide\n')).toHaveLength(action.size)
  })
})

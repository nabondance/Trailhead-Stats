// Reads a query and keeps, of a full answer, what it selects, as the API would.
// Only the syntax of src/queries.js and aliases: no dependency for that.

const TOKENS = /\.\.\.|[A-Za-z_]\w*|\$\w+|[{}()[\]:!=@]|-?\d+|"[^"]*"/g

// The types a profile can be. An answer names its own in `__typename`, and gets
// nothing of the fields asked for the other one.
const PROFILE_TYPES = ['PublicProfile', 'PrivateProfile']

function parseQuery(query) {
  const tokens = query.match(TOKENS)
  let next = 0
  const take = () => tokens[next++]
  const at = token => tokens[next] === token

  // Arguments and variable definitions, brackets included.
  function skipArguments() {
    if (!at('(')) return []
    const inside = []
    for (let depth = 0; next < tokens.length;) {
      const token = take()
      if (token === '(') depth++
      if (token === ')') depth--
      inside.push(token)
      if (depth === 0) break
    }
    return inside
  }

  function skipDirectives() {
    while (at('@')) {
      next += 2
      skipArguments()
    }
  }

  function selectionSet() {
    if (take() !== '{') throw new Error('Expected a selection set')
    const selections = []
    while (!at('}')) {
      if (at('...')) {
        next++
        if (at('on')) {
          next++
          const type = take()
          skipDirectives()
          selections.push({ type, selections: selectionSet() })
        } else {
          selections.push({ fragment: take() })
          skipDirectives()
        }
        continue
      }
      let key = take()
      let name = key
      if (at(':')) {
        next++
        name = take()
      }
      skipArguments()
      skipDirectives()
      const field = { key, name }
      if (at('{')) field.selections = selectionSet()
      selections.push(field)
    }
    next++
    return selections
  }

  const fragments = {}
  let operation
  let variables = []
  while (next < tokens.length) {
    if (take() === 'fragment') {
      const name = take()
      next++ // on
      const type = take()
      fragments[name] = { type, selections: selectionSet() }
    } else {
      if (!at('(') && !at('{')) next++ // The name of the operation.
      variables = skipArguments()
        .filter((token, i, all) => token[0] === '$' && all[i + 1] === ':')
        .map(token => token.slice(1))
      operation = selectionSet()
    }
  }
  return { operation, fragments, variables }
}

// The fields of one object, by response key, fragments and repeats merged.
function collectFields(selections, fragments, value, fields = new Map()) {
  for (const selection of selections) {
    if (selection.key) {
      const field = fields.get(selection.key) ?? []
      fields.set(selection.key, field.concat(selection.selections ?? []))
      continue
    }
    const spread = selection.fragment
      ? fragments[selection.fragment]
      : selection
    if (!spread) throw new Error(`Unknown fragment ${selection.fragment}`)
    const otherProfile =
      PROFILE_TYPES.includes(spread.type) &&
      PROFILE_TYPES.includes(value.__typename) &&
      spread.type !== value.__typename
    if (!otherProfile) {
      collectFields(spread.selections, fragments, value, fields)
    }
  }
  return fields
}

function filterValue(value, selections, fragments) {
  if (Array.isArray(value)) {
    return value.map(item => filterValue(item, selections, fragments))
  }
  if (value === null || typeof value !== 'object') return value
  const fields = collectFields(selections, fragments, value)
  return Object.fromEntries(
    [...fields]
      .filter(([key]) => Object.hasOwn(value, key))
      .map(([key, inner]) => [key, filterValue(value[key], inner, fragments)])
  )
}

// `data` of an answer to `query`, without what the query does not select.
function filterBySelection(query, data) {
  const { operation, fragments } = parseQuery(query)
  return filterValue(data, operation, fragments)
}

export { parseQuery, filterBySelection }

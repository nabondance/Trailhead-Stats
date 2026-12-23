// Contour lines of a height map, joined into as few lines as possible.

// Heights on a grid at least one cell larger than the card on each side, so the
// lines run past its edges.
function heightGrid(height, cell, { width, height: cardHeight }) {
  const columns = Math.ceil(width / cell) + 2
  const rows = Math.ceil(cardHeight / cell) + 2
  const values = new Float64Array((columns + 1) * (rows + 1))
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      values[row * (columns + 1) + column] = height(
        (column - 1) * cell,
        (row - 1) * cell
      )
    }
  }
  return {
    cell,
    columns,
    rows,
    at: (column, row) => values[row * (columns + 1) + column]
  }
}

// Marching squares: every crossing of a grid edge, with the crossings it is
// joined to through the cells on both sides.
function crossings({ cell, columns, rows, at }, level) {
  const nodes = new Map()
  const node = (key, column, row, dx, dy) => {
    if (!nodes.has(key)) {
      const point = [(column - 1 + dx) * cell, (row - 1 + dy) * cell]
      nodes.set(key, { point, links: [], used: false })
    }
    return nodes.get(key)
  }
  const key = (column, row, vertical) =>
    (row * (columns + 1) + column) * 2 + vertical
  // Crossing of the edge from (column, row) to the right, or down.
  const across = (column, row) => {
    const from = at(column, row)
    const to = at(column + 1, row)
    if (from < level === to < level) return []
    const share = (level - from) / (to - from)
    return [node(key(column, row, 0), column, row, share, 0)]
  }
  const down = (column, row) => {
    const from = at(column, row)
    const to = at(column, row + 1)
    if (from < level === to < level) return []
    const share = (level - from) / (to - from)
    return [node(key(column, row, 1), column, row, 0, share)]
  }
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const found = [
        ...across(column, row),
        ...down(column + 1, row),
        ...across(column, row + 1),
        ...down(column, row)
      ]
      for (let i = 0; i < found.length; i += 2) {
        found[i].links.push(found[i + 1])
        found[i + 1].links.push(found[i])
      }
    }
  }
  return [...nodes.values()]
}

// The lines at one level: `{ points, closed }`.
function contourLines(grid, level) {
  const nodes = crossings(grid, level)
  const lines = []
  const follow = start => {
    const points = []
    let current = start
    while (current) {
      current.used = true
      points.push(current.point)
      current = current.links.find(next => !next.used)
    }
    return points
  }
  // Open lines first, from one of their ends.
  for (const node of nodes) {
    if (!node.used && node.links.length === 1) {
      lines.push({ points: follow(node), closed: false })
    }
  }
  for (const node of nodes) {
    if (!node.used) lines.push({ points: follow(node), closed: true })
  }
  return lines
}

// Drops the points closer than `gap` to the previous one, to keep paths short.
function thinned(points, gap) {
  const kept = [points[0]]
  for (const point of points.slice(1, -1)) {
    const [x, y] = kept[kept.length - 1]
    if (Math.hypot(point[0] - x, point[1] - y) >= gap) kept.push(point)
  }
  return [...kept, points[points.length - 1]]
}

export { heightGrid, contourLines, thinned }

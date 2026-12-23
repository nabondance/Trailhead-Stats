import { selectHtmlDisplay } from './display.js'

const FDE_API_NAME = /^agentforce-fde-level-(\d+)-(\d{4})$/
const IR_API_NAME = /^(.+)-ir-(\d{4})$/

function stampsSection(data, inputs) {
  if (inputs.showStampGroup !== 'category') {
    return selectHtmlDisplay(
      inputs.showStamp,
      data.earnedStampsDetails,
      'Stamp',
      inputs.showStampLimit,
      'stamp',
      inputs
    )
  }

  const { fde, ir, event, other } = groupStamps(data.earnedStampsDetails ?? [])
  const list = (stamps, name) =>
    selectHtmlDisplay(
      inputs.showStamp,
      stamps,
      name,
      inputs.showStampLimit,
      'stamp',
      inputs
    )
  return [
    list(fde, 'Agentforce FDE Stamp'),
    list(ir, 'Implementation Ready Stamp'),
    list(event, 'Event Stamp'),
    list(other, 'Other Stamp')
  ].join('')
}

// The highest Agentforce FDE level, undefined without one.
function fdeLevel(stamps) {
  const [top] = groupStamps(stamps).fde
  return top && Number(FDE_API_NAME.exec(top.apiName)[1])
}

// Keeps the highest FDE level and the latest year of each Implementation Ready
// product. A stamp that matches no category goes to `other`, never away.
function groupStamps(stamps) {
  const fde = []
  const ir = []
  const event = []
  const other = []
  for (const stamp of stamps) {
    const fdeMatch = FDE_API_NAME.exec(stamp.apiName)
    const irMatch = IR_API_NAME.exec(stamp.apiName)
    if (fdeMatch) {
      const [, level, year] = fdeMatch
      fde.push({ stamp, level: Number(level), year: Number(year) })
    } else if (irMatch) {
      const [, product, year] = irMatch
      ir.push({ stamp, product, year: Number(year) })
    } else if (/^EVENT/.test(stamp.stampKind)) {
      event.push(stamp)
    } else {
      other.push(stamp)
    }
  }

  const topLevel = keepHighest(fde, 'level')
  const latestIr = ir.filter(
    ({ product, year }) =>
      !ir.some(item => item.product === product && item.year > year)
  )
  return {
    fde: keepHighest(topLevel, 'year').map(({ stamp }) => stamp),
    ir: latestIr.map(({ stamp }) => stamp),
    event,
    other
  }
}

function keepHighest(items, key) {
  const highest = Math.max(...items.map(item => item[key]))
  return items.filter(item => item[key] === highest)
}

export { stampsSection, groupStamps, fdeLevel }

import { medalRow } from './medalRow.js'

function sfdxHardisSection(data, inputs) {
  if (inputs.showSfdxHardis !== 'visible' || !data.sfdxHardis) return ''
  return medalRow(data.sfdxHardis.imageUrl, data.sfdxHardis.name)
}

export { sfdxHardisSection }

import { medalRow } from './medalRow.js'

// Its medal and its name, or null when the card does not show it.
function sfdxHardisMedal({ sfdxHardis }, inputs) {
  if (inputs.showSfdxHardis !== 'visible' || !sfdxHardis) return null
  return { imageUrl: sfdxHardis.imageUrl, text: sfdxHardis.name }
}

const sfdxHardisSection = (data, inputs) =>
  medalRow(sfdxHardisMedal(data, inputs))

export { sfdxHardisMedal, sfdxHardisSection }

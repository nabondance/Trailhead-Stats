import { agentblazerLabel } from '../rankStatus.js'
import { medalRow } from './medalRow.js'

// Its medal and its name, or null when the card does not show it.
function agentblazerMedal({ agentblazer }, inputs) {
  if (inputs.showAgentblazer !== 'visible' || !agentblazer) return null
  return {
    imageUrl: agentblazer.imageUrl,
    text: `Agentblazer ${agentblazerLabel(agentblazer)}`
  }
}

const agentblazerSection = (data, inputs) =>
  medalRow(agentblazerMedal(data, inputs))

export { agentblazerMedal, agentblazerSection }

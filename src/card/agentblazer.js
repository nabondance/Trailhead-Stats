import { agentblazerLabel } from '../rankStatus.js'
import { medalRow } from './medalRow.js'

function agentblazerSection(data, inputs) {
  if (inputs.showAgentblazer !== 'visible' || !data.agentblazer) return ''
  const { agentblazer } = data
  return medalRow(
    agentblazer.imageUrl,
    `Agentblazer ${agentblazerLabel(agentblazer)}`
  )
}

export { agentblazerSection }

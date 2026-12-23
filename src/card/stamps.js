import { selectHtmlDisplay } from './display.js'

function stampsSection(data, inputs) {
  return selectHtmlDisplay(inputs.showStamp, data.earnedStampsDetails, 'Stamp')
}

export { stampsSection }

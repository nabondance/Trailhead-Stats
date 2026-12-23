import { selectHtmlDisplay } from './display.js'

function certificationsSection(data, inputs) {
  return selectHtmlDisplay(
    inputs.showCertification,
    data.certificationsDetails,
    'Certification'
  )
}

export { certificationsSection }

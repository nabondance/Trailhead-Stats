import { getSkillColorMap, getSkillBackgroundColor } from '../cardCss.js'
import { escapeHtml } from '../escape.js'

function skillsSection(data, inputs, styleTheme) {
  const numberTopSkills = inputs.showSkillNumber
  let skillsBarChartHtml = ``
  if (inputs.showSkill == 'visible' && data.skillPointsDetails) {
    // Sort a copy by points, descending: the stats output reads the same data
    const sortedSkills = [...data.skillPointsDetails].sort(
      (a, b) => b.points - a.points
    )

    // Slice to get top N skills
    const topSkills = sortedSkills.slice(0, numberTopSkills)

    // Find the maximum and minimum skill points in the selected top skills
    const maxSkillPoints = Math.max(...topSkills.map(skill => skill.points))
    const minSkillPoints = Math.min(...topSkills.map(skill => skill.points))

    // Dynamically calculate thresholds
    const thresholds = calculateThresholds(topSkills)

    // Calculate logarithmic values and normalize them
    const logMin = logPoints(minSkillPoints)
    const logMax = logPoints(maxSkillPoints)
    const logRange = logMax - logMin
    const minWidth = 200
    const maxWidth = 800

    // Get the skill color map
    const skillColorsMap = getSkillColorMap(styleTheme, inputs)

    // Generate the HTML for the skills bar chart
    skillsBarChartHtml = `<h2>Top ${numberTopSkills?.toLocaleString('fr')} Skill${numberTopSkills > 1 ? 's' : ''}:</h2>`
    skillsBarChartHtml += '<div class="skills-bar-chart">'
    skillsBarChartHtml += topSkills
      .map(skill => {
        // With no range (one skill shown, or equal points) every bar is a
        // top skill, so it gets the full width.
        const normalizedWidth =
          logRange > 0
            ? minWidth +
              ((logPoints(skill.points) - logMin) / logRange) *
                (maxWidth - minWidth)
            : maxWidth

        // Use dynamic color based on thresholds
        const skillColor = getSkillBackgroundColor(
          skill.points,
          thresholds,
          skillColorsMap
        )
        return `
      <div class="skill-container">
        <div class="skill-bar" style="width: ${normalizedWidth}px; background-color: ${skillColor};">
          <span class="skill-name">${escapeHtml(skill.name)}</span>
          <span class="skill-points">${escapeHtml(skill.points.toLocaleString('fr'))}</span>
        </div>
      </div>`
      })
      .join('')

    skillsBarChartHtml += '</div>'
  }

  return skillsBarChartHtml
}

// Log of skill points for the bar scale. A skill with 0 points counts as 1, so
// its log stays finite and it is drawn as the smallest bar.
function logPoints(points) {
  return Math.log(Math.max(points, 1))
}

function calculateThresholds(topSkills) {
  const logs = topSkills.map(skill => logPoints(skill.points))
  const maxLogPoints = Math.max(...logs)
  const minLogPoints = Math.min(...logs)
  const logRange = maxLogPoints - minLogPoints
  // With no range every shown skill is a top skill, so all get the high color
  // (exp(log(x)) is not always exactly x, which made the color unpredictable).
  if (!(logRange > 0)) {
    return { threshold1: -Infinity, threshold2: -Infinity }
  }
  const threshold1 = Math.exp(minLogPoints + logRange / 3)
  const threshold2 = Math.exp(minLogPoints + (2 * logRange) / 3)
  return { threshold1, threshold2 }
}

export { skillsSection }

import {
  getSkillColorMap,
  getSkillBackgroundColor,
  hasCustomSkillColors
} from '../cardCss.js'
import { escapeHtml } from '../escape.js'
import { formatNumber } from '../format.js'
import { heading } from './display.js'
import { isModern } from './modern.js'
import { neighborColors } from './palette.js'

function skillsSection(data, inputs, styleTheme) {
  const numberTopSkills = inputs.showSkillNumber
  let skillsBarChartHtml = ``
  if (inputs.showSkill == 'visible' && data.skillPointsDetails) {
    const skills = topSkills(data.skillPointsDetails, numberTopSkills)
    // No section, rather than a title without any bar
    if (skills.length === 0) return skillsBarChartHtml

    // Generate the HTML for the skills bar chart
    skillsBarChartHtml = heading(
      `Top ${formatNumber(skills.length, inputs.locale)} Skill${skills.length > 1 ? 's' : ''}`,
      inputs
    )
    skillsBarChartHtml += '<div class="skills-bar-chart">'
    skillsBarChartHtml += skillBars(
      skills,
      inputs,
      styleTheme,
      data.rank,
      200,
      800
    )
    skillsBarChartHtml += '</div>'
  }

  return skillsBarChartHtml
}

function topSkills(skills, number) {
  // Sort a copy by points, descending: the stats output reads the same data
  // A negative number would cut from the end of the list, so it counts as 0
  return [...skills]
    .sort((a, b) => b.points - a.points)
    .slice(0, Math.max(number, 0))
}

// With `modern`, the default theme is one color per skill. Another theme and the
// custom colors still win.
const hasOwnColors = inputs =>
  isModern(inputs) &&
  !hasCustomSkillColors(inputs) &&
  [undefined, 'default'].includes(inputs.showSkillTheme)

// One bar per skill, between minWidth and maxWidth pixels.
function skillBars(skills, inputs, styleTheme, rank, minWidth, maxWidth) {
  // Find the maximum and minimum skill points
  const maxSkillPoints = Math.max(...skills.map(skill => skill.points))
  const minSkillPoints = Math.min(...skills.map(skill => skill.points))

  // Dynamically calculate thresholds
  const thresholds = calculateThresholds(skills)

  // Calculate logarithmic values and normalize them
  const logMin = logPoints(minSkillPoints)
  const logMax = logPoints(maxSkillPoints)
  const logRange = logMax - logMin

  // Get the skill color map
  const skillColorsMap = getSkillColorMap(styleTheme, inputs, rank)

  const ownColors = hasOwnColors(inputs)
    ? neighborColors(rank, styleTheme, skills.length)
    : []

  return skills
    .map((skill, index) => {
      // With no range (one skill shown, or equal points) every bar is a
      // top skill, so it gets the full width.
      const normalizedWidth =
        logRange > 0
          ? minWidth +
            ((logPoints(skill.points) - logMin) / logRange) *
              (maxWidth - minWidth)
          : maxWidth

      // Use dynamic color based on thresholds
      const skillColor =
        ownColors[index] ??
        getSkillBackgroundColor(skill.points, thresholds, skillColorsMap)
      return `
      <div class="skill-container">
        <div class="skill-bar" style="width: ${normalizedWidth}px; background-color: ${skillColor};">
          <span class="skill-name">${escapeHtml(skill.name)}</span>
          <span class="skill-points">${escapeHtml(formatNumber(skill.points, inputs.locale))}</span>
        </div>
      </div>`
    })
    .join('')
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

export { skillsSection, skillBars, topSkills }

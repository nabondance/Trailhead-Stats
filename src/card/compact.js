// The `card-layout: compact` card: a landscape summary with a fixed content.
import { escapeHtml } from '../escape.js'
import { formatNumber } from '../format.js'
import { certificationList } from './certifications.js'
import { countersBlock, hasCounters } from './counters.js'
import { limitItems, moreText } from './display.js'
import { isModern } from './modern.js'
import { moreTile } from './moreTile.js'
import { skillBars, topSkills } from './skills.js'

const NUMBER_SKILLS = 3
// Two lines of icons at most without a limit from the user, so that the card
// keeps its landscape shape. The "+X" tile takes the last place.
const ICONS_PER_LINE = 6
const MAX_ICONS = 2 * ICONS_PER_LINE
const CONTENT_WIDTH = 410
const ICON_GAP = 10

const css = `
                <style>
                  .card.compact {
                    box-sizing: border-box;
                    width: 840px;
                    min-height: 280px;
                    padding: 24px;
                    display: flex;
                    line-height: 1.2;
                  }
                  .compact-rank {
                    box-sizing: border-box;
                    flex: none;
                    width: 226px;
                    padding-right: 24px;
                    margin-right: 24px;
                    border-right: 1px solid var(--color-line);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    text-align: center;
                  }
                  .compact-rank img {
                    max-width: 190px;
                    max-height: 160px;
                    margin-bottom: 14px;
                  }
                  .compact-rank h1 {
                    max-width: 100%;
                    margin: 0;
                    font-size: 30px;
                    overflow-wrap: anywhere;
                  }
                  .compact-content {
                    flex: 1;
                    min-width: 0;
                    display: flex;
                    flex-direction: column;
                    justify-content: center;
                    gap: 24px;
                  }
                  .compact-line {
                    display: flex;
                    align-items: center;
                  }
                  .compact-figure {
                    flex: none;
                    width: 132px;
                    white-space: nowrap;
                  }
                  .compact-figure b {
                    display: block;
                    font-size: 34px;
                  }
                  .compact-line .compact-figure + .compact-figure {
                    width: 205px;
                  }
                  .compact-only .compact-line {
                    justify-content: space-between;
                  }
                  .compact-only .compact-line .compact-figure {
                    width: auto;
                    font-size: 26px;
                  }
                  .compact-only .compact-figure b {
                    font-size: 52px;
                  }
                  .compact .skills-bar-chart {
                    display: grid;
                    gap: 6px;
                  }
                  .compact .skill-bar {
                    height: 34px;
                    line-height: 34px;
                  }
                  .compact .skill-name {
                    min-width: 0;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                    padding: 0 10px;
                  }
                  .compact .skill-points {
                    flex: none;
                    padding-right: 10px;
                  }
                  .compact-icons {
                    display: flex;
                    flex-wrap: wrap;
                    gap: ${ICON_GAP}px;
                  }
                  .compact-icon {
                    width: var(--icon-size);
                    height: var(--icon-size);
                    object-fit: contain;
                  }
                </style>`

function figure(value, label) {
  return `<div class="compact-figure"><b>${value}</b>${label}</div>`
}

function countFigure(count, name, locale, plural = count > 1) {
  if (count === undefined || count === null) return ''
  return figure(
    escapeHtml(formatNumber(count, locale)),
    `${name}${plural ? 's' : ''}`
  )
}

function statsLine(data, inputs) {
  if (hasCounters(inputs)) return countersBlock(data, inputs)
  const { locale } = inputs
  return `<div class="compact-line">${countFigure(data.nbBadges, 'Badge', locale)}${countFigure(data.points, 'Point', locale, true)}${countFigure(data.trails, 'Trail', locale)}</div>`
}

function skillsLine(data, inputs, styleTheme) {
  if (inputs.showSkill !== 'visible') return ''
  const complete = (data.skillPointsDetails ?? []).filter(
    skill => skill.name && Number.isFinite(skill.points)
  )
  const skills = topSkills(complete, NUMBER_SKILLS)
  if (skills.length === 0) return ''
  const bars = skillBars(
    skills,
    inputs,
    styleTheme,
    data.rank,
    260,
    CONTENT_WIDTH
  )
  return `
                        <div class="compact-line">${figure(`Top ${formatNumber(skills.length, inputs.locale)}`, `Skill${skills.length > 1 ? 's' : ''}`)}
                          <div class="skills-bar-chart">${bars}</div>
                        </div>`
}

function certificationsLine(data, inputs) {
  if (inputs.showCertification === 'hidden') return ''
  // The icons do not overlap here, as in the table display.
  const certifications = certificationList(data, inputs, 'table')
  if (certifications.length === 0) return ''

  const drawable = certifications.filter(cert => cert.iconUrl).length
  const limit =
    inputs.showCertificationLimit ||
    (drawable > MAX_ICONS ? MAX_ICONS - 1 : MAX_ICONS)
  const { shown, hidden } = limitItems(certifications, limit)
  const places = shown.length + (hidden > 0 ? 1 : 0)
  // A few icons are drawn larger.
  const perLine = places < ICONS_PER_LINE ? ICONS_PER_LINE - 1 : ICONS_PER_LINE
  const size = (CONTENT_WIDTH - (perLine - 1) * ICON_GAP) / perLine
  const icons = shown.map(
    cert => `
                            <img src="${escapeHtml(cert.iconUrl)}" alt="" class="compact-icon"${cert.logoStyle ? ` style="${escapeHtml(cert.logoStyle)}"` : ''}>`
  )
  if (hidden > 0) {
    icons.push(
      moreTile(moreText(hidden, inputs.locale), 'certification', 'compact-icon')
    )
  }
  return `
                        <div class="compact-line">${countFigure(certifications.length, 'Certification', inputs.locale)}
                          <div class="compact-icons" style="--icon-size: ${size}px">${icons.join('')}</div>
                        </div>`
}

function compactCard(data, inputs, styleTheme) {
  const details =
    skillsLine(data, inputs, styleTheme) + certificationsLine(data, inputs)
  const rankIcon = data.rankIcon
    ? `<img src="${escapeHtml(data.rankIcon)}" alt="">`
    : ''
  return `${css}
                <div class="card compact${isModern(inputs) ? ' modern' : ''}${details ? '' : ' compact-only'}">
                    <div class="compact-rank">${rankIcon}<h1>${escapeHtml(data.rank ?? '')}</h1></div>
                    <div class="compact-content">
                        ${statsLine(data, inputs)}${details}
                    </div>
                </div>`
}

export { compactCard }

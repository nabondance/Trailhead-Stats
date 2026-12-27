import * as core from '@actions/core'
import os from 'os'
import path from 'path'
import { generateCard, cardFilePath, CARD_THEMES } from './cardGenerator.js'
import { escapeHtml, escapeMarkdown } from './escape.js'
import {
  currentAgentblazer,
  agentblazerLabel,
  nextRankProgress,
  nextRankRemaining
} from './rankStatus.js'
import { formatNumber, newestFirst } from './format.js'
import {
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync
} from 'fs'
import {
  workspacePath,
  workspaceRoot,
  isInWorkspace,
  isLexicallyInWorkspace,
  linkFromDisplayFile
} from './updateFile.js'
import { cardBranchLink, stagedCard } from './cardBranch.js'

// Cards that get committed must stay in the repository. Without a commit, a
// folder outside it works, e.g. runner.temp for an artifact upload. A path
// inside it can never escape through a symlink.
function cardTarget(inputs, file) {
  // The cards of a card-branch never touch the checkout: a later step that
  // commits everything would put them back in its history.
  if (inputs.cardBranch) return stagedCard(inputs.cardFolder, file)
  return inputs.commit || isLexicallyInWorkspace(file)
    ? workspacePath(file, 'card-path')
    : path.resolve(workspaceRoot(), file)
}

// A link written into the display file is relative to that file, so it works
// from a subfolder. A card outside the repository, only possible without a
// commit, keeps the path it was given.
function cardLink(inputs, file, target) {
  if (inputs.cardBranch) return cardBranchLink(inputs.cardBranch, file)
  if (!isInWorkspace(target)) return file
  return linkFromDisplayFile(inputs.displayFile, target)
}

// Copies both cards next to their targets, then renames them into place. A
// failed copy changes nothing, and a rename replaces a symlink instead of
// writing through it.
function replaceCards(staged, targets) {
  for (const theme of CARD_THEMES) {
    if (lstatSync(targets[theme], { throwIfNoEntry: false })?.isDirectory()) {
      throw new Error(`${path.basename(targets[theme])} is a directory`)
    }
  }
  const swap = mkdtempSync(
    path.join(path.dirname(targets[CARD_THEMES[0]]), '.th-cards-')
  )
  try {
    for (const theme of CARD_THEMES) {
      copyFileSync(staged[theme], path.join(swap, theme))
    }
    for (const theme of CARD_THEMES) {
      renameSync(path.join(swap, theme), targets[theme])
    }
  } finally {
    rmSync(swap, { recursive: true, force: true })
  }
}

async function displayStats(inputs, dataToFormat) {
  core.debug(`Will update the file: ${inputs.displayFile}`)
  core.debug(`Starting to display with type: ${inputs.displayType}`)

  let dataContent
  if (inputs.displayType === 'text') {
    dataContent = displayStatsText(inputs, dataToFormat)
  } else if (inputs.displayType === 'card') {
    dataContent = await displayStatsCard(inputs, dataToFormat)
  } else {
    throw new Error(`${inputs.displayType} is not an accepted type`)
  }

  if (dataContent === undefined || dataContent === null || dataContent === '') {
    throw new Error(
      `Nothing was rendered for display-type ${inputs.displayType}`
    )
  }
  return dataContent
}

// The badges, superbadges or event badges of one list.
const awardDetails = profile =>
  profile.earnedAwards.edges.map(({ node }) => ({
    title: node.award?.title,
    iconUrl: node.award?.icon,
    webUrl: node.award?.content?.webUrl
  }))

function prepareData(
  thRank,
  thBadges,
  thSuperBadges,
  thEventBadges,
  thCertifs,
  thSkills,
  thEarnedStamps,
  // What does not come from the Trailhead profile, and may be missing.
  { isMvp = false, sfdxHardis = null } = {}
) {
  // Prepare dataToFormat
  const trailheadStats = thRank?.data?.profile?.trailheadStats
  const trailheadBadges = thBadges?.data?.profile
  const trailheadSuperBadges = thSuperBadges?.data?.profile
  const trailheadEventBadges = thEventBadges?.data?.profile
  const trailheadCertif = thCertifs?.data?.profile?.credential?.certifications
  const trailheadSkills = thSkills?.data?.profile?.earnedSkills
  const trailheadEarnedStamps = thEarnedStamps?.data?.earnedStamps

  // Refuse to render from incomplete data: it would show `undefined`.
  const missing = Object.entries({
    trailheadStats,
    badges: trailheadBadges?.earnedAwards?.edges,
    superbadges: trailheadSuperBadges?.earnedAwards?.edges,
    'event badges': trailheadEventBadges?.earnedAwards?.edges,
    certifications: trailheadCertif,
    skills: trailheadSkills,
    stamps: trailheadEarnedStamps?.edges
  })
    .filter(([, value]) => value === undefined || value === null)
    .map(([name]) => name)
  if (missing.length > 0) {
    throw new Error(
      `Trailhead data is incomplete (missing: ${missing.join(', ')}), nothing was rendered`
    )
  }

  const badgeDetails = awardDetails(trailheadBadges)
  const superBadgeDetails = awardDetails(trailheadSuperBadges)
  const eventBadgeDetails = awardDetails(trailheadEventBadges)

  // Certifs
  const certificationsDetails = trailheadCertif.map(cert => ({
    title: cert.title,
    dateCompleted: cert.dateCompleted,
    status: cert.status.title,
    expired: cert.status.expired === true,
    maintenanceDueDate: cert.maintenanceDueDate,
    dateExpired: cert.dateExpired,
    // Only used by the generative card backgrounds.
    product: cert.product,
    iconUrl: cert.logoUrl
  }))
  const [lastCertification] = newestFirst(
    certificationsDetails,
    'dateCompleted'
  )

  // Skills
  const skillPointsDetails = trailheadSkills.map(skill => ({
    name: skill.skill.name,
    points: skill.earnedPointsSum
  }))

  // Stamps
  const earnedStampsDetails = trailheadEarnedStamps?.edges.map(edge => ({
    title: edge.node.name,
    eventDate: edge.node.eventDate,
    // The location shown to users, never the raw API kind.
    kind:
      edge.node.kind === 'EVENT_VIRTUAL'
        ? 'Virtual'
        : edge.node.eventLocation || null,
    iconUrl: edge.node.iconUrl,
    // Only used to group the stamps on the card.
    apiName: edge.node.apiName,
    stampKind: edge.node.kind
  }))
  const [lastEarnedStamp] = newestFirst(earnedStampsDetails, 'eventDate')

  return {
    rank: trailheadStats?.rank.title,
    rankIcon: trailheadStats?.rank.imageUrl,
    isMvp,
    points: trailheadStats?.earnedPointsSum,
    trails: trailheadStats?.completedTrailCount,
    agentblazer: currentAgentblazer(trailheadStats.learnerStatusLevels),
    nextRank: nextRankProgress(trailheadStats),
    sfdxHardis,
    badgeDetails,
    nbBadges: trailheadStats?.earnedBadgesCount,
    lastBadge: badgeDetails[0]?.title,
    superBadgeDetails,
    nbSuperBadges: trailheadSuperBadges?.trailheadStats.superbadgeCount,
    lastSuperBadge: superBadgeDetails[0]?.title,
    eventBadgeDetails,
    nbEventBadges: trailheadEventBadges?.earnedAwards?.edges?.length,
    lastEventBadge: eventBadgeDetails[0]?.title,
    certificationsDetails,
    nbCertifs: trailheadCertif?.length,
    lastCertif: lastCertification?.title,
    skillPointsDetails,
    nbEarnedStamps: earnedStampsDetails.length,
    lastEarnedStamp: lastEarnedStamp?.title,
    earnedStampsDetails
  }
}

// The optional lines of the text display: undefined, so left out, when hidden or
// when there is nothing to show.
function agentblazerLine(inputs, { agentblazer }) {
  if (inputs.showAgentblazer !== 'visible' || !agentblazer) return undefined
  return agentblazerLabel(agentblazer)
}

function mvpLine(inputs, { isMvp }) {
  return inputs.showMvp === 'visible' && isMvp === true ? 'Yes' : undefined
}

function sfdxHardisLine(inputs, { sfdxHardis }) {
  if (inputs.showSfdxHardis !== 'visible' || !sfdxHardis) return undefined
  return sfdxHardis.name
}

function nextRankLine(inputs, { nextRank }) {
  if (inputs.showNextRank !== 'visible' || !nextRank) return undefined
  return `${nextRank.title} (${nextRankRemaining(nextRank, inputs.locale)})`
}

// Counts and points stay as they are without a locale.
function textNumber(inputs, value) {
  return inputs.locale ? formatNumber(value, inputs.locale) : value
}

// Every line of the text display, in order: its label and its value.
function textLines(inputs, data) {
  const number = value => textNumber(inputs, value)
  return [
    ['Rank', data.rank],
    ['Salesforce MVP', mvpLine(inputs, data)],
    ['Agentblazer', agentblazerLine(inputs, data)],
    ['Training badge', sfdxHardisLine(inputs, data)],
    ['Next rank', nextRankLine(inputs, data)],
    ['Badges', number(data.nbBadges)],
    ['Points', number(data.points)],
    ['Number of trails completed', number(data.trails)],
    ['Number of Certification', number(data.nbCertifs)],
    ['Last Certification earned', data.lastCertif],
    ['Number of Superbadges', number(data.nbSuperBadges)],
    ['Last Superbadge earned', data.lastSuperBadge],
    ['Number of Event Badges', number(data.nbEventBadges)],
    ['Last Event Badge earned', data.lastEventBadge],
    ['Main skill', data.skillPointsDetails[0]?.name],
    ['Number of Stamps Earned', number(data.nbEarnedStamps)],
    ['Last Stamp earned', data.lastEarnedStamp]
  ].filter(([, value]) => value !== undefined && value !== null)
}

const TEXT_FORMATS = {
  md: lines =>
    lines
      .map(([label, value]) => ` ${label}: ${escapeMarkdown(value)}  \n`)
      .join(''),
  html: lines =>
    `<ul>${lines
      .map(([label, value]) => `<li>${label}: ${escapeHtml(value)}</li>\n`)
      .join('')}</ul>`
}

function displayStatsText(inputs, data) {
  const content = TEXT_FORMATS[inputs.fileFormat]?.(textLines(inputs, data))
  core.debug(`Stats to be displayed:\n${content}`)
  return content
}

// The profile a click on the card opens, or undefined without a link.
function profileUrl({ cardLink, trailheadUsername }) {
  if (cardLink === 'none') return undefined
  return `https://www.salesforce.com/trailblazer/${encodeURIComponent(trailheadUsername)}`
}

// Above `standard`, the PNG has more pixels than the card is wide, so its width
// has to be set. An SVG is always as wide as the card.
function needsWidth({ cardFormat, cardResolution = 'standard' }) {
  return cardFormat !== 'svg' && cardResolution !== 'standard'
}

const CARD_MARKUP = {
  // GitHub hides the image of the other theme by the end of the address of the
  // link around it, not of the image. It adds that link to an image without one.
  // So each image has its own link, with the same end, and no empty link stays.
  md: (inputs, files) => {
    const url = profileUrl(inputs)
    const images = CARD_THEMES.map(theme => {
      const alt = `Trailhead-Stats-${theme === 'light' ? 'Light' : 'Dark'}`
      const only = `#gh-${theme}-mode-only`
      const src = `${files[theme]}${only}`
      // Markdown has no width, so the images are then HTML tags, which GitHub
      // accepts.
      if (needsWidth(inputs)) {
        const image = `<img alt="${alt}" src="${src}" width="840">`
        return url ? `<a href="${url}${only}">${image}</a>` : image
      }
      const image = `![${alt}](${src})`
      return url ? `[${image}](${url}${only})` : image
    })
    // The blank line after the tags ends the HTML: without it, a heading right
    // after the end tag would show as plain text.
    return `\n${images.join('\n')}${needsWidth(inputs) ? '\n' : ''}`
  },
  html: (inputs, files) => {
    const url = profileUrl(inputs)
    const width = needsWidth(inputs) ? ' width="840"' : ''
    const picture = `<picture>
    <source media="(prefers-color-scheme: light)" srcset="${files.light}">
    <source media="(prefers-color-scheme: dark)" srcset="${files.dark}">
    <img alt="Shows the Trailhead Stats card in either light or dark theme." src="${files.light}"${width}>
</picture>`
    return url ? `\n<a href="${url}">\n${picture}\n</a>` : `\n${picture}`
  }
}

async function displayStatsCard(inputs, dataToFormat) {
  const staging = mkdtempSync(path.join(os.tmpdir(), 'th-cards-'))
  try {
    // Create the card path if it doesn't exist.
    mkdirSync(cardTarget(inputs, inputs.cardPath), { recursive: true })

    // Render both cards aside first, so a failed render leaves the existing
    // cards untouched. At once, because the time goes to Chromium and to the
    // images it loads. Both have settled before the staging folder is removed.
    const renders = await Promise.allSettled(
      CARD_THEMES.map(theme =>
        generateCard(dataToFormat, { ...inputs, cardPath: staging }, theme)
      )
    )
    const failed = renders.find(({ status }) => status === 'rejected')
    if (failed) throw failed.reason
    const staged = Object.fromEntries(
      CARD_THEMES.map((theme, i) => [theme, renders[i].value])
    )

    // Check every target before replacing any.
    const cardLinks = {}
    const targets = {}
    for (const theme of CARD_THEMES) {
      const file = cardFilePath(inputs.cardPath, theme, inputs.cardFormat)
      targets[theme] = cardTarget(inputs, file)
      cardLinks[theme] = cardLink(inputs, file, targets[theme])
    }
    replaceCards(staged, targets)
    core.debug(`Card images saved in ${inputs.cardPath}`)
    return CARD_MARKUP[inputs.fileFormat]?.(inputs, cardLinks)
  } catch (err) {
    // A failed or timed-out render must stop the run before any file is
    // written or committed.
    throw new Error(`Error generating the card: ${err.message || err}`)
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}

export { displayStats, displayStatsCard, prepareData }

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

// Cards that get committed must stay in the repository. Without a commit, a
// folder outside it works, e.g. runner.temp for an artifact upload. A path
// inside it can never escape through a symlink.
function cardTarget(inputs, file) {
  return inputs.commit || isLexicallyInWorkspace(file)
    ? workspacePath(file, 'card-path')
    : path.resolve(workspaceRoot(), file)
}

// A link written into the display file is relative to that file, so it works
// from a subfolder. A card outside the repository, only possible without a
// commit, keeps the path it was given.
function cardLink(inputs, file, target) {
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

  // Work on data
  // Badges
  const badgeDetails = trailheadBadges.earnedAwards.edges.map(edge => ({
    title: edge.node.award?.title,
    iconUrl: edge.node.award?.icon,
    webUrl: edge.node.award?.content?.webUrl
  }))

  // SuperBadges
  const superBadgeDetails = trailheadSuperBadges.earnedAwards.edges.map(
    edge => ({
      title: edge.node.award?.title,
      iconUrl: edge.node.award?.icon,
      webUrl: edge.node.award?.content?.webUrl
    })
  )

  // EventBadges
  const eventBadgeDetails = trailheadEventBadges.earnedAwards.edges.map(
    edge => ({
      title: edge.node.award?.title,
      iconUrl: edge.node.award?.icon,
      webUrl: edge.node.award?.content?.webUrl
    })
  )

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
  const sortedCertifications = newestFirst(
    certificationsDetails,
    'dateCompleted'
  )
  const lastCertification =
    sortedCertifications.length > 0 ? sortedCertifications[0] : null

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
  const sortedEarnedStamps = newestFirst(earnedStampsDetails, 'eventDate')
  const lastEarnedStamps =
    sortedEarnedStamps.length > 0 ? sortedEarnedStamps[0] : null

  // Data ready to be used
  const dataToFormat = {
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
    lastEarnedStamp: lastEarnedStamps?.title,
    earnedStampsDetails
  }

  return dataToFormat
}

function displayStatsText(inputs, dataToFormat) {
  switch (inputs.fileFormat) {
    case 'md':
      return displayStatsTextMd(inputs, dataToFormat)
    case 'html':
      return displayStatsTextHtml(inputs, dataToFormat)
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

function displayStatsTextMd(inputs, dataToFormat) {
  let dataContent = ''

  // Add info to the dataContent
  dataContent += appDC('Rank', dataToFormat.rank)
  dataContent += appDC('Salesforce MVP', mvpLine(inputs, dataToFormat))
  dataContent += appDC('Agentblazer', agentblazerLine(inputs, dataToFormat))
  dataContent += appDC('Training badge', sfdxHardisLine(inputs, dataToFormat))
  dataContent += appDC('Next rank', nextRankLine(inputs, dataToFormat))
  dataContent += appDC('Badges', textNumber(inputs, dataToFormat.nbBadges))
  dataContent += appDC('Points', textNumber(inputs, dataToFormat.points))
  dataContent += appDC(
    'Number of trails completed',
    textNumber(inputs, dataToFormat.trails)
  )
  dataContent += appDC(
    'Number of Certification',
    textNumber(inputs, dataToFormat.nbCertifs)
  )
  dataContent += appDC('Last Certification earned', dataToFormat.lastCertif)
  dataContent += appDC(
    'Number of Superbadges',
    textNumber(inputs, dataToFormat.nbSuperBadges)
  )
  dataContent += appDC('Last Superbadge earned', dataToFormat.lastSuperBadge)
  dataContent += appDC(
    'Number of Event Badges',
    textNumber(inputs, dataToFormat.nbEventBadges)
  )
  dataContent += appDC('Last Event Badge earned', dataToFormat.lastEventBadge)
  dataContent += appDC('Main skill', dataToFormat.skillPointsDetails[0]?.name)
  dataContent += appDC(
    'Number of Stamps Earned',
    textNumber(inputs, dataToFormat.nbEarnedStamps)
  )
  dataContent += appDC('Last Stamp earned', dataToFormat.lastEarnedStamp)

  core.debug(`Stats to be displayed:\n${dataContent}`)

  return dataContent
}

function displayStatsTextHtml(inputs, dataToFormat) {
  let dataContent = `<ul>`

  // Add info to the dataContent
  dataContent += appDChtml('Rank', dataToFormat.rank)
  dataContent += appDChtml('Salesforce MVP', mvpLine(inputs, dataToFormat))
  dataContent += appDChtml('Agentblazer', agentblazerLine(inputs, dataToFormat))
  dataContent += appDChtml(
    'Training badge',
    sfdxHardisLine(inputs, dataToFormat)
  )
  dataContent += appDChtml('Next rank', nextRankLine(inputs, dataToFormat))
  dataContent += appDChtml('Badges', textNumber(inputs, dataToFormat.nbBadges))
  dataContent += appDChtml('Points', textNumber(inputs, dataToFormat.points))
  dataContent += appDChtml(
    'Number of trails completed',
    textNumber(inputs, dataToFormat.trails)
  )
  dataContent += appDChtml(
    'Number of Certification',
    textNumber(inputs, dataToFormat.nbCertifs)
  )
  dataContent += appDChtml('Last Certification earned', dataToFormat.lastCertif)
  dataContent += appDChtml(
    'Number of Superbadges',
    textNumber(inputs, dataToFormat.nbSuperBadges)
  )
  dataContent += appDChtml(
    'Last Superbadge earned',
    dataToFormat.lastSuperBadge
  )
  dataContent += appDChtml(
    'Number of Event Badges',
    textNumber(inputs, dataToFormat.nbEventBadges)
  )
  dataContent += appDChtml(
    'Last Event Badge earned',
    dataToFormat.lastEventBadge
  )
  dataContent += appDChtml(
    'Main skill',
    dataToFormat.skillPointsDetails[0]?.name
  )
  dataContent += appDChtml(
    'Number of Stamps Earned',
    textNumber(inputs, dataToFormat.nbEarnedStamps)
  )
  dataContent += appDChtml('Last Stamp earned', dataToFormat.lastEarnedStamp)
  dataContent += '</ul>'

  core.debug(`Stats to be displayed:\n${dataContent}`)
  return dataContent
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
    const fullPathLight = cardLinks.light
    const fullPathDark = cardLinks.dark

    // Above `standard`, the PNG has more pixels than the card is wide. Markdown
    // has no width, so its images are then HTML tags, which GitHub accepts. The
    // blank line after them ends the HTML: without it, a heading right after the
    // end tag would show as plain text. An SVG is always as wide as the card.
    const isStandard =
      inputs.cardFormat === 'svg' ||
      (inputs.cardResolution ?? 'standard') === 'standard'
    const width = isStandard ? '' : ' width="840"'

    // Construct the image display depending on the file format
    let dataContent = ''
    switch (inputs.fileFormat) {
      case 'md':
        dataContent = isStandard
          ? `
![Trailhead-Stats-Light](${fullPathLight}#gh-light-mode-only)
![Trailhead-Stats-Dark](${fullPathDark}#gh-dark-mode-only)`
          : `
<img alt="Trailhead-Stats-Light" src="${fullPathLight}#gh-light-mode-only"${width}>
<img alt="Trailhead-Stats-Dark" src="${fullPathDark}#gh-dark-mode-only"${width}>
`
        break
      case 'html':
        dataContent = `
<a href="https://www.salesforce.com/trailblazer/${inputs.trailheadUsername}">
<picture>
    <source media="(prefers-color-scheme: light)" srcset="${fullPathLight}">
    <source media="(prefers-color-scheme: dark)" srcset="${fullPathDark}">
    <img alt="Shows the Trailhead Stats card in either light or dark theme." src="${fullPathLight}"${width}>
</picture>
</a>`
        break
    }
    return dataContent
  } catch (err) {
    // A failed or timed-out render must stop the run before any file is
    // written or committed.
    throw new Error(`Error generating the card: ${err.message || err}`)
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}

function appDC(propertyLabel, propertyValue) {
  if (propertyValue !== undefined && propertyValue !== null) {
    return ` ${propertyLabel}: ${escapeMarkdown(propertyValue)}  \n`
  }
  return ''
}

function appDChtml(propertyLabel, propertyValue) {
  if (propertyValue !== undefined && propertyValue !== null) {
    return `<li>${propertyLabel}: ${escapeHtml(propertyValue)}</li>\n`
  }
  return ''
}

export { displayStats, displayStatsCard, prepareData }

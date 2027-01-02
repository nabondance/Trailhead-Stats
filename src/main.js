import * as core from '@actions/core'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { displayStats, prepareData } from './displayStats.js'
import { toStatsOutput } from './statsOutput.js'
import { ActionInputs } from './actionInputs.js'
import {
  currentBranchRef,
  updateStatsOnFile,
  pushUpdatedFile,
  switchToBranch
} from './updateFile.js'
import { assertCardBranch, publishCards } from './cardBranch.js'
import { reportUnknownInputs } from './unknownInputs.js'
import { reportUnusedInputs } from './unusedInputs.js'
import { cardFiles } from './cardGenerator.js'
import {
  fetchTrailblazerRankInfo,
  fetchTrailblazerBadgeLists,
  fetchTrailblazerCertifsInfo,
  fetchTrailblazerSkillsInfo,
  fetchTrailblazerEarnedStampsInfo
} from './getStats.js'
import { fetchMvpStatus } from './mvpStatus.js'
import { fetchSfdxHardis } from './sfdxHardis.js'

/**
 * Runs the fetches concurrently with one shared AbortSignal. The first failure
 * aborts the others, so they stop retrying and paging, and it is the error
 * that is thrown, never the AbortErrors that follow it.
 * @param {Array<(signal: AbortSignal) => Promise<any>>} fetches
 * @returns {Promise<any[]>} The results, in order.
 */
async function fetchAllOrNone(fetches) {
  const controller = new AbortController()
  let firstError
  return Promise.all(
    fetches.map(async start => {
      try {
        return await start(controller.signal)
      } catch (error) {
        if (!controller.signal.aborted) {
          firstError = error
          controller.abort()
        }
        throw firstError
      }
    })
  )
}

/**
 * The main function for the action.
 * @returns {Promise<void>} Resolves when the action is complete.
 */
async function run() {
  // Undoes the branch switch, whatever happens after it.
  let restoreCheckout = () => {}
  // Where the cards of a card-branch are drawn.
  let cardFolder = ''
  try {
    // First: a misspelled name can be why the inputs are refused.
    reportUnknownInputs()
    const inputs = new ActionInputs()
    reportUnusedInputs(inputs)
    core.debug(`Getting stats for ${inputs.trailheadUsername}`)

    // Get stats. The calls are independent, so they run concurrently.
    // Promise.all rejects on the first failure, so the run still stops before
    // anything is rendered or committed: never fall back to partial data.
    const username = inputs.trailheadUsername
    const [
      thRank,
      [thBadges, thSuperBadges, thEventBadges],
      thCertifs,
      thSkills,
      thEarnedStamps,
      isMvp,
      sfdxHardis
    ] = await fetchAllOrNone([
      signal => fetchTrailblazerRankInfo(username, signal),
      signal => fetchTrailblazerBadgeLists(username, signal),
      signal => fetchTrailblazerCertifsInfo(username, signal),
      signal => fetchTrailblazerSkillsInfo(username, signal),
      signal => fetchTrailblazerEarnedStampsInfo(username, signal),
      // Optional: they never fail, and do nothing when they are hidden.
      signal => fetchMvpStatus(inputs, signal),
      signal => fetchSfdxHardis(inputs, signal)
    ])
    core.debug(`All stats received.`)

    // Throws on incomplete data, before any branch switch or write.
    const data = prepareData(
      thRank,
      thBadges,
      thSuperBadges,
      thEventBadges,
      thCertifs,
      thSkills,
      thEarnedStamps,
      { isMvp, sfdxHardis }
    )

    // The output display type only sets the output: no file, branch or commit.
    const updatesFile = inputs.displayType !== 'output'

    // Nothing is published without a card or without a commit.
    const cardBranch =
      inputs.displayType === 'card' && inputs.commit ? inputs.cardBranch : ''
    if (cardBranch !== '') {
      assertCardBranch(cardBranch)
      cardFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'th-card-branch-'))
    }

    // Write on the target branch, from the cards to the display file. Done
    // after every fetch, so a failed one leaves the checkout alone.
    let isLost = false
    if (updatesFile && inputs.branch !== '') {
      // Without a commit, restoring the checkout discards the update.
      isLost =
        !inputs.commit && currentBranchRef() !== `refs/heads/${inputs.branch}`
      restoreCheckout = switchToBranch(inputs.branch, inputs.token)
    }

    // Update file if wanted
    if (updatesFile) {
      // Update stats on file
      const dataContent = await displayStats(
        { ...inputs, cardBranch, cardFolder },
        data
      )
      updateStatsOnFile(inputs.displayFile, dataContent)

      // Commit file if wanted
      if (inputs.commit) {
        const cards =
          inputs.displayType === 'card'
            ? cardFiles(inputs.cardPath, inputs.cardFormat)
            : []
        // The cards first, so the display file never links to a missing image.
        if (cardBranch !== '') {
          publishCards(cards, { ...inputs, cardFolder })
        }
        // Commit the display file and, for a card, only the two card images.
        pushUpdatedFile(
          inputs.displayFile,
          cardBranch === '' ? cards : [],
          inputs.token,
          inputs.commitMessage,
          () => updateStatsOnFile(inputs.displayFile, dataContent)
        )
      } else if (isLost) {
        core.warning(
          `commit is false: the update of ${inputs.displayFile} on branch ${inputs.branch} is lost when the checkout is restored. Remove commit: false to keep it, or the branch input.`
        )
      } else {
        core.info(
          `commit is false: ${inputs.displayFile} was updated and not committed.`
        )
      }
    }

    core.setOutput('stats', toStatsOutput(username, data))
    if (!updatesFile) {
      core.info('display-type is output: only the stats output was set.')
    }
  } catch (error) {
    // Fail the workflow step if an error occurs
    core.setFailed(error.message)
  } finally {
    if (cardFolder) fs.rmSync(cardFolder, { recursive: true, force: true })
    // Later steps of the job must not run the target branch's code.
    try {
      restoreCheckout()
    } catch (error) {
      core.setFailed(error.message)
    }
  }
}

export { run }

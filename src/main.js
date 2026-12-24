import * as core from '@actions/core'
import { displayStats, prepareData } from './displayStats.js'
import { toStatsOutput } from './statsOutput.js'
import { ActionInputs } from './actionInputs.js'
import {
  updateStatsOnFile,
  pushUpdatedFile,
  switchToBranch
} from './updateFile.js'
import { cardFiles } from './cardGenerator.js'
import {
  fetchTrailblazerRankInfo,
  fetchTrailblazerBadgesInfo,
  fetchTrailblazerSuperBadgesInfo,
  fetchTrailblazerEventBadgesInfo,
  fetchTrailblazerCertifsInfo,
  fetchTrailblazerSkillsInfo,
  fetchTrailblazerEarnedStampsInfo
} from './getStats.js'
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
  try {
    const inputs = new ActionInputs()
    core.debug(`Getting stats for ${inputs.trailheadUsername}`)

    // Get stats. The calls are independent, so they run concurrently.
    // Promise.all rejects on the first failure, so the run still stops before
    // anything is rendered or committed: never fall back to partial data.
    const username = inputs.trailheadUsername
    const [
      thRank,
      thBadges,
      thSuperBadges,
      thEventBadges,
      thCertifs,
      thSkills,
      thEarnedStamps,
      sfdxHardis
    ] = await fetchAllOrNone([
      signal => fetchTrailblazerRankInfo(username, signal),
      signal => fetchTrailblazerBadgesInfo(username, signal),
      signal => fetchTrailblazerSuperBadgesInfo(username, signal),
      signal => fetchTrailblazerEventBadgesInfo(username, signal),
      signal => fetchTrailblazerCertifsInfo(username, signal),
      signal => fetchTrailblazerSkillsInfo(username, signal),
      signal => fetchTrailblazerEarnedStampsInfo(username, signal),
      // Optional: never fails, and does nothing unless it is asked for.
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
      { sfdxHardis }
    )

    // The output display type only sets the output: no file, branch or commit.
    const updatesFile = inputs.displayType !== 'output'

    // Write on the target branch, from the cards to the display file. Done
    // after every fetch, so a failed one leaves the checkout alone.
    if (updatesFile && inputs.branch !== '') {
      restoreCheckout = switchToBranch(inputs.branch, inputs.token)
    }

    // Update file if wanted
    if (updatesFile) {
      // Update stats on file
      const dataContent = await displayStats(inputs, data)
      updateStatsOnFile(inputs.displayFile, dataContent)

      // Commit file if wanted
      if (inputs.commit) {
        // Commit the display file and, for a card, only the two card images.
        pushUpdatedFile(
          inputs.displayFile,
          inputs.displayType === 'card' ? cardFiles(inputs.cardPath) : [],
          inputs.token,
          inputs.commitMessage
        )
      }
    }

    core.setOutput('stats', toStatsOutput(username, data))
  } catch (error) {
    // Fail the workflow step if an error occurs
    core.setFailed(error.message)
  } finally {
    // Later steps of the job must not run the target branch's code.
    try {
      restoreCheckout()
    } catch (error) {
      core.setFailed(error.message)
    }
  }
}

export { run }

const core = require('@actions/core')
const { displayStats } = require('./displayStats')
const { ActionInputs } = require('./actionInputs')
const {
  updateStatsOnFile,
  pushUpdatedFile,
  switchToBranch
} = require('./updateFile')
const { cardFiles } = require('./cardGenerator')
const {
  fetchTrailblazerRankInfo,
  fetchTrailblazerBadgesInfo,
  fetchTrailblazerSuperBadgesInfo,
  fetchTrailblazerEventBadgesInfo,
  fetchTrailblazerCertifsInfo,
  fetchTrailblazerSkillsInfo,
  fetchTrailblazerEarnedStampsInfo
} = require('./getStats')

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
      thEarnedStamps
    ] = await Promise.all([
      fetchTrailblazerRankInfo(username),
      fetchTrailblazerBadgesInfo(username),
      fetchTrailblazerSuperBadgesInfo(username),
      fetchTrailblazerEventBadgesInfo(username),
      fetchTrailblazerCertifsInfo(username),
      fetchTrailblazerSkillsInfo(username),
      fetchTrailblazerEarnedStampsInfo(username)
    ])
    core.debug(`All stats received.`)

    // Write on the target branch, from the cards to the display file. Done
    // after every fetch, so a failed one leaves the checkout alone.
    if (inputs.outputOnly === 'false' && inputs.branch !== '') {
      restoreCheckout = switchToBranch(inputs.branch, inputs.token)
    }

    // Update Readme
    const dataContent = await displayStats(
      inputs,
      thRank,
      thBadges,
      thSuperBadges,
      thEventBadges,
      thCertifs,
      thSkills,
      thEarnedStamps
    )

    // Update file if wanted
    if (inputs.outputOnly === 'false') {
      // Update stats on file
      updateStatsOnFile(inputs.displayFile, dataContent)

      // Commit file if wanted
      if (inputs.noCommit === 'false') {
        // Commit the display file and, for a card, only the two card images.
        pushUpdatedFile(
          inputs.displayFile,
          inputs.displayType === 'card' ? cardFiles(inputs.cardPath) : [],
          inputs.token
        )
      }
    }

    const encodedOutput = Buffer.from(JSON.stringify(dataContent)).toString(
      'base64'
    )
    core.setOutput('stats', encodedOutput)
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

module.exports = {
  run
}

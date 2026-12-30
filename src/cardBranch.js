// The `card-branch` input: the card images go to a branch of their own, which
// always holds a single commit, so the old images never pile up in the history.
import * as core from '@actions/core'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { isCardFile } from './cardGenerator.js'
import {
  COMMIT_EMAIL,
  COMMIT_USER,
  MAX_PUSHES,
  assertBranchInput,
  commitMessage,
  currentBranchRef,
  fetchBranch,
  git,
  isSshUrl,
  originFetchAndPushUrls,
  originUrls,
  pushAuth,
  repoPath,
  serverUrl,
  workspacePath,
  workspaceRoot
} from './updateFile.js'

// Where a card is until it is published: a folder outside the checkout, with the
// same tree, so a card-path never leaves it.
function stagedCard(folder, file) {
  const target = workspacePath(file, 'card-path')
  return path.join(folder, path.relative(workspaceRoot(), target))
}

// Where a card is on the branch: the same path as without the input.
function pathOnBranch(file) {
  const target = workspacePath(file, 'card-path')
  // The card itself is not written there, so only its folder is resolved.
  return path
    .join(repoPath(path.dirname(target)), path.basename(target))
    .split(path.sep)
    .join('/')
}

// The address of the repository on GitHub, from origin, which is where the
// cards are pushed: the workflow can check out another repository than its own.
function repositoryUrl() {
  const [url = ''] = originUrls()
  const isHttp = /^https?:\/\//i.test(url)
  if (isHttp || isSshUrl(url)) {
    const name = url.match(/[/:]([\w.-]+\/[\w.-]+?)(\.git)?\/*$/)?.[1]
    // An SSH host can be an alias, so it says nothing about the web address.
    if (name) return `${isHttp ? new URL(url).origin : serverUrl()}/${name}`
  }
  return `${serverUrl()}/${process.env.GITHUB_REPOSITORY}`
}

// Also the characters that would end a Markdown link.
const encodeSegment = text =>
  encodeURIComponent(text).replace(
    /[!'()*]/g,
    char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  )

// The link of a card in the display file. GitHub gives this address to the
// relative images of a README too, so it also works in a private repository and
// on GitHub Enterprise Server, unlike raw.githubusercontent.com.
function cardBranchLink(cardBranch, file) {
  const target = `${cardBranch}/${pathOnBranch(file)}`
  return `${repositoryUrl()}/raw/${target.split('/').map(encodeSegment).join('/')}`
}

const explain = (cardBranch, error) =>
  new Error(
    `Error publishing the cards on branch ${cardBranch}: ${error.message}`
  )

// What can be checked before anything is drawn or written, on the original
// checkout: the `branch` input replaces it afterwards.
function assertCardBranch(cardBranch) {
  try {
    assertBranchInput(cardBranch, 'card-branch')
    if (currentBranchRef() === `refs/heads/${cardBranch}`) {
      throw new Error(
        'it is the checked out branch, and its content would be replaced. Use a branch for the cards only'
      )
    }
  } catch (error) {
    throw explain(cardBranch, error)
  }
}

// The tip of the branch on origin ('' without it), and whether it is the default
// one.
function readRemote(ref, auth) {
  const lines = git(
    'ls-remote',
    ['ls-remote', '--symref', 'origin', 'HEAD', ref],
    auth
  )
    .split('\n')
    .map(line => line.split('\t'))
  return {
    isDefault: lines.some(
      ([value, name]) => name === 'HEAD' && value === `ref: ${ref}`
    ),
    tip: lines.find(([, name]) => name === ref)?.[0] || ''
  }
}

// Whether someone else moved the branch from `checked`. With several push URLs,
// one can accept `ours` while another refuses: that is not a move. False when it
// cannot be read.
function hasMoved(ref, checked, ours, auth) {
  try {
    const { tip } = readRemote(ref, auth)
    return tip !== checked && tip !== ours
  } catch (error) {
    core.debug(`Could not read the branch again: ${error.message}`)
    return false
  }
}

// The files of a branch this action may replace: a single commit, with nothing
// but cards. Anything else is someone's work.
function readCards(commit) {
  const refuse = reason => {
    throw new Error(
      `the branch already exists and ${reason}, which would be lost. Use another name, or delete the branch first`
    )
  }
  // The commit itself, not `git log`, which hides the parents that a shallow
  // checkout does not have.
  const [header] = git('cat-file', ['cat-file', 'commit', commit]).split('\n\n')
  if (/^parent /m.test(header)) refuse('has a history')
  const files = new Map()
  const entries = git('ls-tree', [
    'ls-tree',
    '-r',
    '-z',
    '--full-tree',
    commit
  ]).split('\0')
  for (const entry of entries.filter(Boolean)) {
    const [, mode, id, file] = entry.match(/^(\d+) \w+ (\w+)\t([^]*)$/)
    if (!mode.startsWith('100') || !isCardFile(file)) {
      refuse(`holds other files than cards (${JSON.stringify(file)})`)
    }
    files.set(file, id)
  }
  return files
}

// Writes a tree with these files, through an index of its own: the checkout and
// what is staged in it do not change.
function writeTree(files) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'th-index-'))
  try {
    const env = { ...process.env, GIT_INDEX_FILE: path.join(folder, 'index') }
    const entries = [...files].map(([file, id]) => `100644 ${id}\t${file}\0`)
    git('update-index', ['update-index', '-z', '--add', '--index-info'], {
      env,
      input: entries.join('')
    })
    return git('write-tree', ['write-tree'], { env }).trim()
  } finally {
    fs.rmSync(folder, { recursive: true, force: true })
  }
}

// One try: checks the branch as it is now, then pushes over that commit only.
// Returns false when it moved in between, so the check has to be done again.
function pushCards(cards, inputs, ref, auth, lastTry) {
  const { cardBranch, cardFolder } = inputs
  const { isDefault, tip } = readRemote(ref, auth)
  if (isDefault) {
    throw new Error(
      'it is the default branch, and its content would be replaced. Use a branch for the cards only'
    )
  }

  let current = ''
  let files = new Map()
  if (tip) {
    const tracking = fetchBranch(cardBranch, auth)
    current = git('rev-parse', ['rev-parse', '--verify', tracking]).trim()
    files = readCards(current)
  }
  for (const file of cards) {
    // No filter: the branch has no .gitattributes, so Git LFS or a line
    // ending conversion set for the checked out branch must not apply.
    const id = git('hash-object', [
      'hash-object',
      '-w',
      '--no-filters',
      '--',
      stagedCard(cardFolder, file)
    ]).trim()
    files.set(pathOnBranch(file), id)
  }

  const tree = writeTree(files)
  if (
    current &&
    git('rev-parse', ['rev-parse', `${current}^{tree}`]).trim() === tree
  ) {
    core.debug('No card changed. Skipping the push of the cards.')
    core.info(`The cards on branch ${cardBranch} did not change.`)
    return true
  }
  const commit = git('commit-tree', [
    ...COMMIT_USER,
    ...COMMIT_EMAIL,
    'commit-tree',
    tree,
    '-m',
    commitMessage(inputs.commitMessage, inputs.displayFile)
  ]).trim()
  try {
    git(
      'push',
      [
        ...auth.noHooks,
        'push',
        // Only over the commit that was just checked. Empty means no branch.
        `--force-with-lease=${ref}:${current}`,
        'origin',
        `${commit}:${ref}`
      ],
      auth
    )
  } catch (error) {
    if (lastTry || !hasMoved(ref, current, commit, auth)) throw error
    return false
  }
  core.debug(`Cards pushed to branch: ${cardBranch}`)
  core.info(`Pushed the cards to branch ${cardBranch}.`)
  return true
}

/**
 * Replaces the commit of the branch with one that has these cards, and creates
 * the branch if needed. The cards of another card-path or format stay, for the
 * workflows that draw several cards. Nothing is pushed when no card changed.
 * @param {string[]} cards - The path of each card, in card-path.
 * @param {{ cardBranch: string, cardFolder: string, token: string,
 *   commitMessage: string, displayFile: string }} inputs - The inputs, and the
 *   folder where the cards were drawn.
 */
function publishCards(cards, inputs) {
  const { cardBranch } = inputs
  try {
    const ref = `refs/heads/${cardBranch}`
    const auth = pushAuth(inputs.token, originFetchAndPushUrls())
    for (let pushes = 1; ; pushes++) {
      const lastTry = pushes === MAX_PUSHES
      if (pushCards(cards, inputs, ref, auth, lastTry)) return
      core.info(`The branch ${ref} moved during the run, trying again.`)
    }
  } catch (error) {
    throw explain(cardBranch, error)
  }
}

export { assertCardBranch, cardBranchLink, publishCards, stagedCard }

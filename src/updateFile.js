import * as core from '@actions/core'
import childProcess from 'child_process'
import fs from 'fs'
import path from 'path'
import { validateBranchNameField } from './validators.js'

const START_TAG = '<!--TH_Stats:start-->'
const END_TAG = '<!--TH_Stats:end-->'
const COMMIT_USER = ['-c', 'user.name=Trailhead-Stats']
const COMMIT_EMAIL = ['-c', 'user.email=Trailhead-Stats@noreply.github.com']
// Same as the commit-message default in action.yml.
const DEFAULT_COMMIT_MESSAGE = 'Update Trailhead Stats in {file}'
// When the branch moves during the run, the commit is made again on its new tip.
const MAX_PUSHES = 3

function workspaceRoot() {
  return path.resolve(process.env.GITHUB_WORKSPACE || process.cwd())
}

function isInside(root, target) {
  const relative = path.relative(root, target)
  return (
    relative === '' ||
    (relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative))
  )
}

function exists(target) {
  try {
    fs.lstatSync(target)
    return true
  } catch {
    return false
  }
}

function realpathOrNull(target) {
  try {
    return fs.realpathSync(target)
  } catch {
    return null // a dangling symlink
  }
}

// Git's own folders, as real paths: the git dir of this worktree, the common
// one (refs, objects, config), and `.git` at the root even when git cannot
// tell, e.g. outside a repository.
function gitDirs(root) {
  const dirs = [path.join(root, '.git')]
  try {
    const [gitDir, commonDir] = git('rev-parse', [
      'rev-parse',
      '--absolute-git-dir',
      '--git-common-dir'
    ]).split('\n')
    dirs.push(gitDir, path.resolve(root, commonDir))
  } catch {
    // Not a repository: only the `.git` path above applies.
  }
  return dirs.map(realpathOrNull).filter(Boolean)
}

// Resolves a user-given path inside the workspace and rejects anything that
// escapes it, through `..` or through a symlink (dangling ones included), or
// that lands in git's own folders, e.g. through a symlink to `.git/refs`.
function workspacePath(relativePath, inputName) {
  const root = workspaceRoot()
  const resolved = path.resolve(root, relativePath)
  let existing = resolved
  while (!exists(existing) && path.dirname(existing) !== existing) {
    existing = path.dirname(existing)
  }
  const real = realpathOrNull(existing)
  if (
    !isInside(root, resolved) ||
    real === null ||
    !isInside(fs.realpathSync(root), real)
  ) {
    throw new Error(
      `${inputName} must stay inside the repository, got: ${relativePath}`
    )
  }
  if (gitDirs(root).some(dir => isInside(dir, real))) {
    throw new Error(
      `${inputName} must not point inside the .git folder, got: ${relativePath}`
    )
  }
  return resolved
}

// display-file is relative to the repository, even with a leading slash
// (`/README.md`), as in v2. An absolute path already inside it is kept.
function displayFilePath(displayFile) {
  const relative =
    path.isAbsolute(displayFile) && !isInside(workspaceRoot(), displayFile)
      ? displayFile.replace(/^\/+/, '')
      : displayFile
  return workspacePath(relative, 'display-file')
}

// The path git tracks: symlinks are followed as far as the path exists, so a
// symlinked display file is committed at its target.
function repoPath(file) {
  let existing = file
  const missing = []
  while (!exists(existing) && path.dirname(existing) !== existing) {
    missing.unshift(path.basename(existing))
    existing = path.dirname(existing)
  }
  return path.relative(
    fs.realpathSync(workspaceRoot()),
    path.join(fs.realpathSync(existing), ...missing)
  )
}

// What to do about a failure of git, added after its own message. Only the parts
// that git does not translate are matched.
const GIT_HINTS = [
  [
    /denied to github-actions\[bot\]/,
    'Add `permissions: contents: write` to the job.'
  ],
  [
    /terminal prompts disabled|could not read (Username|Password)/,
    'git has no credentials for origin: give the `token` input, or keep the credentials of actions/checkout (remove `persist-credentials: false`).'
  ]
]

// Runs git without a shell, so input values are never interpreted. The error
// names the command but never echoes its arguments or environment, and any
// secret is scrubbed from git's own output. Tokens are removed from the
// environment, so hooks and filters do not inherit them.
function git(label, args, { env, input, secrets = [] } = {}) {
  const gitEnv = {
    ...(env || process.env),
    // Paths are file names, never patterns: `*` or `[` match themselves.
    GIT_LITERAL_PATHSPECS: '1',
    // Without credentials, git fails at once instead of waiting for them.
    GIT_TERMINAL_PROMPT: '0'
  }
  delete gitEnv.GITHUB_TOKEN
  delete gitEnv.INPUT_TOKEN
  try {
    return childProcess.execFileSync('git', args, {
      cwd: workspaceRoot(),
      env: gitEnv,
      encoding: 'utf8',
      input,
      maxBuffer: 64 * 1024 * 1024,
      stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe']
    })
  } catch (error) {
    let detail =
      String(error.stderr || '').trim() || `exit code ${error.status}`
    for (const secret of secrets) detail = detail.split(secret).join('***')
    // A missing folder to run in gives the same code as a missing git.
    if (error.code === 'ENOENT' && exists(workspaceRoot())) {
      detail = 'git was not found. Install it on the runner and add it to PATH'
    }
    const hint = GIT_HINTS.find(([match]) => match.test(detail))?.[1]
    if (hint) detail = `${detail}\n${hint}`
    const failure = new Error(`git ${label} failed: ${detail}`)
    failure.status = error.status
    throw failure
  }
}

function serverUrl() {
  return (process.env.GITHUB_SERVER_URL || 'https://github.com').replace(
    /\/+$/,
    ''
  )
}

function extraHeaderKey() {
  return `http.${serverUrl()}/.extraheader`
}

function originUrls(...options) {
  return git('remote', ['remote', 'get-url', ...options, '--all', 'origin'])
    .split('\n')
    .map(url => url.trim())
    .filter(Boolean)
}

// `git push origin` sends to every push URL, so each one has to qualify.
const originPushUrls = () => originUrls('--push')

// `git ls-remote` and `git fetch` use the fetch URLs, which can differ.
const originFetchAndPushUrls = () => [
  ...new Set([...originUrls(), ...originPushUrls()])
]

// Git traces would write the Authorization header to a file or the log.
function withoutGitTraces(env) {
  return Object.fromEntries(
    Object.entries(env).filter(
      ([name]) => !/^GIT_(TRACE|CURL_VERBOSE)/.test(name)
    )
  )
}

function isSshUrl(url) {
  if (/^(ssh|git\+ssh|ssh\+git):\/\//i.test(url)) return true
  // scp-like syntax: `host:path` or `user@host:path`, with no scheme.
  return !/^[a-z][a-z0-9+.-]*:\/\//i.test(url) && /^[^/]+:/.test(url)
}

// Why a token cannot authenticate a push to this remote, if so. The header is
// scoped to the GitHub server, so anywhere else it would be silently unused.
function tokenProblem(url) {
  if (isSshUrl(url)) {
    return 'the token input only works with an HTTPS remote, but origin uses SSH. Remove the input to push with the SSH key'
  }
  if (/^http:\/\//i.test(url)) {
    return 'the token input only works with an HTTPS remote, but origin uses plain HTTP'
  }
  // A local remote would run its own hooks with the credential in their env.
  if (!/^https:\/\//i.test(url)) {
    return 'the token input only works with an HTTPS remote'
  }
  if (new URL(url).origin !== new URL(serverUrl()).origin) {
    return `the token input only applies to ${serverUrl()}, but origin is on another host`
  }
  return null
}

function isLexicallyInWorkspace(target) {
  return isInside(workspaceRoot(), path.resolve(workspaceRoot(), target))
}

function isInWorkspace(target) {
  try {
    workspacePath(target, 'path')
    return true
  } catch {
    return false
  }
}

// How a card link must be written for the display file that contains it.
function linkFromDisplayFile(displayFile, target) {
  const from = repoPath(displayFilePath(displayFile))
  // The card itself is replaced, so only its folder is resolved.
  const to = path.join(repoPath(path.dirname(target)), path.basename(target))
  return path.relative(path.dirname(from), to).split(path.sep).join('/')
}

function hasPersistedAuth() {
  try {
    const values = git('config', [
      'config',
      '--get-all',
      extraHeaderKey()
    ]).split('\n')
    values.pop() // the output ends with a newline
    // An empty value clears the headers set before it.
    return values.length > 0 && values[values.length - 1] !== ''
  } catch {
    return false // `git config --get-all` exits 1 when the key is unset
  }
}

// GIT_CONFIG_COUNT/KEY/VALUE need git 2.31. Older versions ignore them
// silently and would push with other credentials.
function assertEnvConfigSupported() {
  const version = git('version', ['--version']).match(/(\d+)\.(\d+)/)
  const [major, minor] = version ? version.slice(1).map(Number) : [0, 0]
  if (major < 2 || (major === 2 && minor < 31)) {
    throw new Error(
      `pushing with a token needs git 2.31 or newer, found ${version ? version[0] : 'unknown'}`
    )
  }
}

// An injected token must not go through a connection that skips TLS checks.
function assertTlsVerified(urls) {
  const refuse = source => {
    throw new Error(
      `refusing to send the token with TLS verification disabled (${source})`
    )
  }
  if ('GIT_SSL_NO_VERIFY' in process.env) refuse('GIT_SSL_NO_VERIFY')
  for (const origin of urls) {
    // The value that applies to this remote, whatever other hosts are set to.
    let verify = ''
    try {
      verify = git('config', [
        'config',
        '--type=bool',
        '--get-urlmatch',
        'http.sslVerify',
        origin
      ]).trim()
    } catch (error) {
      if (error.status !== 1) throw error // 1 means the key is not set
    }
    if (verify === 'false') refuse('http.sslVerify')
  }
}

// Files changed by commits that this push would also send.
function unpushedFiles() {
  try {
    git('rev-parse', ['rev-parse', '--verify', '--quiet', 'HEAD'])
  } catch (error) {
    if (error.status === 1) return [] // an unborn branch has no commits yet
    throw error
  }
  return git('log', [
    'log',
    '--format=',
    '--name-only',
    '-z',
    'HEAD',
    '--not',
    '--remotes=origin',
    '--'
  ])
    .split('\0')
    .map(file => file.replace(/^\n+/, ''))
    .filter(Boolean)
}

// Git LFS uploads through a pre-push hook, which is off for an injected token.
function assertNotLfs(paths) {
  const files = [...new Set([...paths, ...unpushedFiles()])]
  const fields = git('check-attr', ['check-attr', '-z', '--stdin', 'filter'], {
    input: `${files.join('\0')}\0`
  }).split('\0')
  // The output is a sequence of path, attribute and value.
  for (let i = 2; i < fields.length; i += 3) {
    if (fields[i] === 'lfs') {
      throw new Error(
        'this push includes files tracked by Git LFS, whose upload hook does not run with a token passed to this action. Give the token to actions/checkout instead'
      )
    }
  }
}

// Which token to push with, in order: the `token` input; else nothing, when
// actions/checkout persisted credentials (including a PAT given to checkout);
// else a GITHUB_TOKEN set in the step env, as v2 used it. An explicit token
// that cannot apply is an error; an env token is just left unused.
function pushToken(token, urls) {
  const problem = urls.map(tokenProblem).find(Boolean)
  if (token) {
    if (problem) throw new Error(problem)
    return token
  }
  if (problem || hasPersistedAuth()) return ''
  return process.env.GITHUB_TOKEN || ''
}

// A token replaces any persisted Authorization header: an empty value resets
// git's header list, then ours is added. Passed through the environment, so it
// never shows up in a command line or an error. Hooks are disabled for the
// whole commit and push, since they could reach the token. Every URL the
// token may go to is checked: the push URLs by default.
function pushAuth(inputToken, urls = originPushUrls()) {
  const token = pushToken(inputToken, urls)
  if (!token) return { env: process.env, secrets: [], noHooks: [] }
  assertEnvConfigSupported()
  assertTlsVerified(urls)
  const basic = Buffer.from(`x-access-token:${token}`).toString('base64')
  core.setSecret(token)
  core.setSecret(basic)
  const key = extraHeaderKey()
  const n = Number(process.env.GIT_CONFIG_COUNT) || 0
  return {
    env: {
      ...withoutGitTraces(process.env),
      GIT_CONFIG_COUNT: String(n + 2),
      [`GIT_CONFIG_KEY_${n}`]: key,
      [`GIT_CONFIG_VALUE_${n}`]: '',
      [`GIT_CONFIG_KEY_${n + 1}`]: key,
      [`GIT_CONFIG_VALUE_${n + 1}`]: `AUTHORIZATION: basic ${basic}`
    },
    secrets: [token, basic],
    noHooks: ['-c', 'core.hooksPath=/dev/null']
  }
}

// The branch that is checked out, which is where the commit belongs. A
// detached HEAD (pull request merge ref, tag) has no branch to push to.
function targetBranch() {
  let ref
  try {
    // The full ref: `--short` turns it into `heads/x` when a tag is also `x`.
    ref = git('symbolic-ref', ['symbolic-ref', '--quiet', 'HEAD']).trim()
  } catch (error) {
    // Exit 1 means detached. Anything else is a real git error to report.
    if (error.status !== 1) throw error
    throw new Error(
      'cannot commit from a detached HEAD (pull request or tag checkout). Run the workflow on a branch (schedule, push or workflow_dispatch), or set commit: false'
    )
  }
  if (!ref.startsWith('refs/heads/')) {
    throw new Error(`cannot push to ${ref}: HEAD is not on a branch`)
  }
  return ref
}

// The branch checked out, or '' for a detached HEAD.
function currentBranchRef() {
  try {
    return git('symbolic-ref', ['symbolic-ref', '--quiet', 'HEAD']).trim()
  } catch (error) {
    if (error.status !== 1) throw error
    return ''
  }
}

// A path as git writes it in `HEAD:path`: with `/`, on Windows too.
function gitPath(file, separator = path.sep) {
  return file.split(separator).join('/')
}

// The commit of this exact branch on origin, or '' without it.
function remoteTip(ref, auth) {
  const line = git('ls-remote', ['ls-remote', 'origin', ref], auth)
    .split('\n')
    .map(text => text.split('\t'))
    .find(([, name]) => name === ref)
  return line?.[0] || ''
}

// Whether origin has this exact branch. `ls-remote` exits 2 when nothing
// matches, and its patterns match ref suffixes, so the name is compared too.
function remoteHasBranch(ref, auth) {
  try {
    return git('ls-remote', ['ls-remote', '--exit-code', 'origin', ref], auth)
      .split('\n')
      .some(line => line.split('\t')[1] === ref)
  } catch (error) {
    if (error.status === 2) return false
    throw error
  }
}

// What `git checkout` needs to come back to HEAD as it is now: its branch, or
// its commit when detached.
function checkoutTarget() {
  const current = currentBranchRef()
  if (current.startsWith('refs/heads/')) {
    // Never guessed from a remote branch of the same name.
    return ['--no-guess', current.slice('refs/heads/'.length)]
  }
  return [
    '--detach',
    git('rev-parse', ['rev-parse', '--verify', 'HEAD']).trim()
  ]
}

// Puts back the checkout switchToBranch replaced. Forced, since only this
// action wrote to the tracked files after a switch from a clean checkout.
function restoreCheckout(target, branch) {
  try {
    git('checkout', ['checkout', '--quiet', '--force', ...target, '--'])
    core.debug(`Checkout restored from branch: ${branch}`)
  } catch (error) {
    throw new Error(
      `Error restoring the checkout after branch ${branch}: ${error.message}. The workspace is still on ${branch}: do not run later steps on it`
    )
  }
}

// `checkout -B` moves an existing local branch to origin's. That is only safe
// when nothing is lost: the local branch must already be part of origin's.
function assertNoLocalOnlyCommits(branch, ref, tracking) {
  try {
    git('rev-parse', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])
  } catch (error) {
    if (error.status === 1) return // no local branch
    throw error
  }
  try {
    git('merge-base', ['merge-base', '--is-ancestor', ref, tracking])
  } catch (error) {
    if (error.status !== 1) throw error
    throw new Error(
      `the local branch ${branch} has commits that are not on origin. Push or delete it before this step`
    )
  }
}

// The checks that `branch` and `card-branch` share, before git uses the name.
function assertBranchInput(branch, inputName) {
  // Checked again before git sees it, then git has the last word.
  if (branch === '') {
    throw new Error(`${inputName} must be a valid git branch name, got: ""`)
  }
  validateBranchNameField(branch, inputName)
  // Pull request code may have run before this step and changed the git
  // config the token would then go through.
  const event = process.env.GITHUB_EVENT_NAME || ''
  if (event.startsWith('pull_request')) {
    throw new Error(
      `the ${inputName} input cannot be used in a ${event} workflow. Run it on schedule, push or workflow_dispatch`
    )
  }
  git('check-ref-format', ['check-ref-format', '--branch', branch])
}

// Fetches a branch of origin and returns its tracking ref.
function fetchBranch(branch, auth) {
  // A shallow checkout stays shallow instead of fetching all the history.
  const shallow =
    git('rev-parse', ['rev-parse', '--is-shallow-repository']).trim() === 'true'
  const tracking = `refs/remotes/origin/${branch}`
  git(
    'fetch',
    [
      ...auth.noHooks,
      'fetch',
      '--quiet',
      '--no-tags',
      '--no-recurse-submodules',
      ...(shallow ? ['--depth=1'] : []),
      'origin',
      `+refs/heads/${branch}:${tracking}`
    ],
    auth
  )
  return tracking
}

// Checks out the `branch` input, as it is on origin, so the display file and
// the cards are read, written and committed there. It must already exist:
// a branch is never created. Returns the function that restores the original
// checkout, to call once the push is done or has failed, so that later steps
// of the job never run the target branch's code.
function switchToBranch(branch, token = '') {
  try {
    assertBranchInput(branch, 'branch')
    const ref = `refs/heads/${branch}`
    // Keep the checked out branch, and any commit made on it by an earlier
    // step: the push then behaves as without the input.
    const switching = currentBranchRef() !== ref
    // The restore discards changes to tracked files, so there must be none.
    if (
      switching &&
      git('status', ['status', '--porcelain', '--untracked-files=no']) !== ''
    ) {
      throw new Error(
        'the workspace has uncommitted changes to tracked files. Commit or discard them before this step: the original checkout is restored afterwards'
      )
    }
    const auth = pushAuth(token, originFetchAndPushUrls())
    if (!remoteHasBranch(ref, auth)) {
      throw new Error(
        `branch ${branch} does not exist on origin. Create it first: this action never creates a branch`
      )
    }
    // No fetch without a switch: in a shallow clone it would make HEAD look
    // unpushed, and the push could not start again from the new tip.
    if (!switching) return () => {}
    const tracking = fetchBranch(branch, auth)
    assertNoLocalOnlyCommits(branch, ref, tracking)
    const original = checkoutTarget()
    // Ignored files are overwritten by default: an earlier step's build output
    // that the target branch tracks would be replaced, then deleted by the
    // restore. Fail instead.
    git('checkout', [
      'checkout',
      '--quiet',
      '--no-overwrite-ignore',
      '-B',
      branch,
      tracking,
      '--'
    ])
    core.debug(`Checked out branch: ${branch}`)
    return () => restoreCheckout(original, branch)
  } catch (error) {
    throw new Error(`Error switching to branch ${branch}: ${error.message}`)
  }
}

// What comes before and after the block of the tags, or null without them.
function aroundBlock(content) {
  const start = content.indexOf(START_TAG)
  const end = content.indexOf(END_TAG, start)
  if (start === -1 || end === -1) return null
  return [content.substring(0, start), content.substring(end + END_TAG.length)]
}

const TAG_LINES = `${START_TAG}\n${END_TAG}`

function updateStatsOnFile(displayFile, dataContent) {
  try {
    const filePath = displayFilePath(displayFile)
    const around = aroundBlock(fs.readFileSync(filePath, 'utf8'))
    if (!around) {
      throw new Error(
        `Start or end tag not found in ${displayFile}. Add these two lines where the stats go:\n${TAG_LINES}`
      )
    }

    const [before, after] = around
    fs.writeFileSync(
      filePath,
      `${before}${START_TAG}\n${dataContent}\n${END_TAG}${after}`,
      'utf8'
    )
    core.debug('File updated successfully.')
  } catch (error) {
    const hint =
      error.code === 'ENOENT'
        ? `. Create the file with these two lines, or check display-file and the checked out branch:\n${TAG_LINES}`
        : ''
    throw new Error(`Error updating ${displayFile}: ${error.message}${hint}`)
  }
}

// Fills the {file} placeholder with the display file, relative to the
// repository so a runner path never lands in the history. A function
// replacement, so `$&` or `$1` in a file name are not special.
function commitMessage(template, displayFile) {
  const file = path.relative(workspaceRoot(), displayFilePath(displayFile))
  return template.replace(/\{file\}/g, () => file)
}

// The commit a new one can be made again on, after the branch moved, or '' when
// that would lose something: an earlier step's commit that is not on this branch
// of origin, or its uncommitted changes to the display file outside the tags.
function retryBase(file, ref) {
  try {
    const unpushed = git('rev-list', [
      'rev-list',
      '--max-count=1',
      'HEAD',
      // This branch only: another one of origin does not keep the commit here.
      `^refs/remotes/origin/${ref.slice('refs/heads/'.length)}`,
      '--'
    ])
    if (unpushed !== '') return ''
    // As checked out, so line ending conversions do not count as changes.
    const committed = aroundBlock(
      git('cat-file', ['cat-file', '--filters', `HEAD:${gitPath(file)}`])
    )
    const current = aroundBlock(
      fs.readFileSync(path.join(workspaceRoot(), file), 'utf8')
    )
    if (!committed || JSON.stringify(committed) !== JSON.stringify(current)) {
      return ''
    }
    return git('rev-parse', ['rev-parse', '--verify', 'HEAD']).trim()
  } catch {
    return '' // no commit yet, no tracking ref, or a new display file
  }
}

// A file that git does not track and that `git status` does not list, not even
// as ignored, can never be committed: the run would look up to date.
function warnIfNeverCommitted(file) {
  const listed = (command, ...options) =>
    git(command, [command, '-z', ...options, '--', file]) !== ''
  if (listed('ls-files') || listed('status', '--porcelain', '--ignored')) {
    return false
  }
  const parts = file.split(path.sep)
  const nested = parts
    .slice(0, -1)
    .map((_, i) => parts.slice(0, i + 1).join('/'))
    .find(folder => exists(path.join(workspaceRoot(), folder, '.git')))
  const otherCase = git('ls-files', ['ls-files', '-z'])
    .split('\0')
    .find(tracked => tracked.toLowerCase() === file.toLowerCase())
  let reason = 'git does not list it'
  if (nested) {
    reason = `it is inside another git repository, ${nested}, and only the one at the root of the workspace is committed`
  } else if (otherCase) {
    reason = `git tracks it as ${otherCase}: write display-file with the same case`
  }
  core.warning(`${file} was written but is not committed: ${reason}.`)
  return true
}

// Commits only the display file and the given card files. Returns what the push
// needs, or null when there is nothing to commit.
function commitUpdate(displayFile, cardFiles, token, message) {
  const paths = [
    displayFilePath(displayFile),
    ...cardFiles
      .map(file => workspacePath(file, 'card-path'))
      .filter(file => fs.existsSync(file))
  ].map(repoPath)

  // Nothing to commit is a success, whatever is checked out. Ignored files
  // are listed so that `git add` reports them instead of a silent no-op.
  const changes = git('status', [
    'status',
    '--porcelain',
    '--ignored',
    '--',
    ...paths
  ]).trim()
  const neverCommitted = paths.filter(warnIfNeverCommitted).length > 0
  const upToDate = () => {
    // The warning already says why nothing is committed.
    if (!neverCommitted) {
      core.info(
        `${paths[0]}${cardFiles.length > 0 ? ' and the cards are' : ' is'} already up to date, nothing to commit.`
      )
    }
    return null
  }
  if (changes === '') return upToDate()

  // Every check runs before the first change to the index.
  const branch = targetBranch()
  const auth = pushAuth(token)
  if (auth.noHooks.length > 0) assertNotLfs(paths)
  const { secrets } = auth
  const base = retryBase(paths[0], branch)

  git('add', [...auth.noHooks, 'add', '--', ...paths], { secrets })
  // Staged changes can cancel out against the new content.
  const staged = git('diff', [
    'diff',
    '--cached',
    '--name-only',
    '-z',
    '--',
    ...paths
  ])
    .split('\0')
    .filter(Boolean)
  if (staged.length === 0) return upToDate()

  git(
    'commit',
    [
      ...auth.noHooks,
      ...COMMIT_USER,
      ...COMMIT_EMAIL,
      'commit',
      '--only',
      // A separate argument without a shell: the message is never parsed
      // as an option or interpreted, whatever it starts with or contains.
      '-m',
      commitMessage(message, displayFile),
      '--',
      ...paths
    ],
    { secrets }
  )
  return { branch, auth, base, staged }
}

// The tracking ref of the branch if someone else moved it on origin, or '' if it
// did not move or cannot be read. Our own commit there is not a move: with
// several push URLs, one can accept it while another refuses.
function movedBranch(ref, base, token) {
  try {
    // The fetch URL can differ from the push URL the token was checked for.
    const auth = pushAuth(token, originFetchAndPushUrls())
    const tip = remoteTip(ref, auth)
    const ours = git('rev-parse', ['rev-parse', '--verify', 'HEAD']).trim()
    // Read before fetching: a fetch of an unmoved branch would still cut the
    // history of a shallow clone.
    if (!tip || tip === base || tip === ours) return ''
    return fetchBranch(ref.slice('refs/heads/'.length), auth)
  } catch (error) {
    core.debug(`Could not read the branch again: ${error.message}`)
    return ''
  }
}

// Replaces our commit, which was not pushed, with the new tip of the branch,
// then puts the cards back. The checkout keeps the other local changes, and
// fails rather than overwrite one.
function moveToNewTip(ref, tracking, cardFiles, noHooks, pushError) {
  const cards = cardFiles
    .filter(file => fs.existsSync(workspacePath(file, 'card-path')))
    .map(file => [file, fs.readFileSync(workspacePath(file, 'card-path'))])
  try {
    git('checkout', [
      ...noHooks,
      'checkout',
      '--quiet',
      '--no-overwrite-ignore',
      '--no-track',
      '-B',
      ref.slice('refs/heads/'.length),
      tracking,
      '--'
    ])
  } catch (error) {
    throw new Error(
      `${pushError.message}. The branch moved, but the commit could not be made again on it: ${error.message}`
    )
  }
  for (const [file, bytes] of cards) {
    // Checked again: the new tip can have other folders and symlinks.
    const target = workspacePath(file, 'card-path')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    // A link there is replaced, never written through to another file.
    fs.rmSync(target, { force: true })
    fs.writeFileSync(target, bytes)
  }
}

// Commits only the display file and the given card files, then pushes them to
// the checked out branch: the one the workflow runs on, or the `branch` input.
// `applyUpdate` writes the block in the display file again, which is needed to
// start over when the branch moved during the run.
function pushUpdatedFile(
  displayFile,
  cardFiles = [],
  token = '',
  message = DEFAULT_COMMIT_MESSAGE,
  applyUpdate = null
) {
  try {
    for (let pushes = 1; ; pushes++) {
      const commit = commitUpdate(displayFile, cardFiles, token, message)
      if (!commit) {
        core.debug('No changes detected. Skipping commit and push.')
        return
      }
      const { branch, auth, base, staged } = commit
      try {
        git('push', [...auth.noHooks, 'push', 'origin', `HEAD:${branch}`], auth)
        core.debug(`Changes pushed to branch: ${branch}`)
        const name = branch.slice('refs/heads/'.length)
        core.info(`Pushed a commit to ${name}: ${staged.join(', ')}.`)
        return
      } catch (pushError) {
        // git's message is translated, so the branch is read instead.
        const tracking =
          applyUpdate && base && pushes < MAX_PUSHES
            ? movedBranch(branch, base, token)
            : ''
        if (!tracking) throw pushError
        core.info(
          `The branch ${branch} moved during the run, trying again on its new tip, where the local branch stays.`
        )
        moveToNewTip(branch, tracking, cardFiles, auth.noHooks, pushError)
        applyUpdate()
      }
    }
  } catch (error) {
    throw new Error(`Error pushing changes: ${error.message}`)
  }
}

export {
  COMMIT_EMAIL,
  COMMIT_USER,
  MAX_PUSHES,
  assertBranchInput,
  currentBranchRef,
  fetchBranch,
  git,
  gitPath,
  isSshUrl,
  originFetchAndPushUrls,
  originUrls,
  pushAuth,
  repoPath,
  serverUrl,
  updateStatsOnFile,
  pushUpdatedFile,
  switchToBranch,
  commitMessage,
  DEFAULT_COMMIT_MESSAGE,
  workspacePath,
  workspaceRoot,
  isInWorkspace,
  isLexicallyInWorkspace,
  linkFromDisplayFile
}

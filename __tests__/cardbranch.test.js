/**
 * Runs the real git commands against a throwaway repository and a local bare
 * remote, as updatefile.test.js does.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import childProcess from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import * as core from '@actions/core'
import {
  assertCardBranch,
  cardBranchLink,
  publishCards,
  stagedCard
} from '../src/cardBranch.js'
import { switchToBranch } from '../src/updateFile.js'

vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))

const ENV_KEYS = [
  'GITHUB_WORKSPACE',
  'GITHUB_SERVER_URL',
  'GITHUB_REPOSITORY',
  'GITHUB_EVENT_NAME',
  'GITHUB_TOKEN',
  'INPUT_TOKEN',
  'GIT_CONFIG_GLOBAL',
  'GIT_CONFIG_NOSYSTEM',
  'GIT_CONFIG_COUNT'
]
const savedEnv = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]))
const IDENTITY = ['-c', 'user.name=t', '-c', 'user.email=t@t']
const CARDS = ['images/TScard-light.png', 'images/TScard-dark.png']

let tmp, ws, remote, cardFolder

const run = (cwd, ...args) =>
  childProcess
    .execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' })
    .trim()
const write = (file, content) => {
  fs.mkdirSync(path.dirname(path.join(ws, file)), { recursive: true })
  fs.writeFileSync(path.join(ws, file), content)
}
const tip = (branch = 'cards') => run(remote, 'rev-parse', branch)
const files = () =>
  run(remote, 'ls-tree', '-r', '--name-only', 'cards').split('\n')
const history = () => run(remote, 'rev-list', '--count', 'cards')
const content = file => run(remote, 'show', `cards:${file}`)

// Draws the cards where generateCard would, then publishes them.
function publish(text, { cards = CARDS, ...inputs } = {}) {
  for (const file of cards) {
    const target = stagedCard(cardFolder, file)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, `${text} ${path.basename(file)}`)
  }
  publishCards(cards, {
    cardBranch: 'cards',
    cardFolder,
    token: '',
    commitMessage: 'Update {file}',
    displayFile: 'README.md',
    ...inputs
  })
}

// A branch made by someone, from the current one or without its history.
function pushBranch(name, files, { orphan = false } = {}) {
  run(ws, 'switch', '-q', ...(orphan ? ['--orphan'] : ['-c']), name)
  for (const file of files) write(file, 'theirs')
  run(ws, 'add', '-A')
  run(ws, ...IDENTITY, 'commit', '-q', '--allow-empty', '-m', 'theirs')
  run(ws, 'push', '-q', 'origin', name)
  run(ws, 'switch', '-q', 'main')
  run(ws, 'branch', '-qD', name)
  return tip(name)
}

beforeEach(() => {
  vi.clearAllMocks()
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'th-cardbr-')))
  ws = path.join(tmp, 'ws')
  remote = path.join(tmp, 'remote.git')
  cardFolder = path.join(tmp, 'drawn')
  for (const key of ENV_KEYS) delete process.env[key]
  process.env.GIT_CONFIG_GLOBAL = path.join(tmp, 'gitconfig')
  process.env.GIT_CONFIG_NOSYSTEM = '1'
  fs.writeFileSync(process.env.GIT_CONFIG_GLOBAL, '')

  run(tmp, 'init', '-q', '--bare', '-b', 'main', remote)
  run(tmp, 'init', '-q', '-b', 'main', ws)
  write('README.md', 'Hello\n')
  run(ws, 'add', '.')
  run(ws, ...IDENTITY, 'commit', '-qm', 'init')
  run(ws, 'remote', 'add', 'origin', remote)
  run(ws, 'push', '-q', 'origin', 'main')
  process.env.GITHUB_WORKSPACE = ws
  process.env.GITHUB_REPOSITORY = 'octocat/octocat'
})

afterEach(() => {
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe('publishCards', () => {
  it('creates the branch, with the cards only', () => {
    publish('first')

    expect(files().sort()).toEqual([...CARDS].sort())
    expect(content(CARDS[0])).toBe('first TScard-light.png')
    expect(history()).toBe('1')
    expect(run(remote, 'log', '--format=%an|%s', 'cards')).toBe(
      'Trailhead-Stats|Update README.md'
    )
  })

  it('replaces the commit at each update', () => {
    publish('first')
    const first = tip()
    publish('second')

    expect(tip()).not.toBe(first)
    expect(content(CARDS[1])).toBe('second TScard-dark.png')
    expect(history()).toBe('1')
  })

  it('pushes nothing when the cards did not change', () => {
    publish('same')
    const first = tip()
    // Another message would give another commit.
    publish('same', { commitMessage: 'Other' })

    expect(tip()).toBe(first)
  })

  it('leaves the checkout, the index and the other branches alone', () => {
    write('staged.txt', 'staged')
    run(ws, 'add', 'staged.txt')
    const before = [run(ws, 'status', '--porcelain'), tip('main')]
    publish('first')
    publish('second')

    expect([run(ws, 'status', '--porcelain'), tip('main')]).toEqual(before)
    expect(run(ws, 'symbolic-ref', 'HEAD')).toBe('refs/heads/main')
    expect(run(ws, 'branch', '--format=%(refname:short)')).toBe('main')
  })

  it('keeps the cards of another folder and of another format', () => {
    const others = ['other/TScard-light.svg', 'other/TScard-dark.svg']
    publish('png')
    publish('svg', { cards: others })
    publish('new')

    expect(files().sort()).toEqual([...CARDS, ...others].sort())
    expect(content(others[0])).toBe('svg TScard-light.svg')
    expect(content(CARDS[0])).toBe('new TScard-light.png')
    expect(history()).toBe('1')
  })

  it('puts the cards at the root for the root card-path', () => {
    publish('root', { cards: ['./TScard-light.png', './TScard-dark.png'] })

    expect(files().sort()).toEqual(['TScard-dark.png', 'TScard-light.png'])
  })

  it('stores the image as it is, whatever .gitattributes says', () => {
    write('.gitattributes', '*.png filter=lfs\n*.svg text eol=lf\n')
    run(ws, 'config', 'filter.lfs.clean', 'echo pointer')
    run(ws, 'config', 'filter.lfs.required', 'true')
    publish('a\r\nb')

    const image = childProcess.execFileSync(
      'git',
      ['show', `cards:${CARDS[0]}`],
      { cwd: remote, encoding: 'utf8' }
    )
    expect(image).toBe('a\r\nb TScard-light.png')
  })

  it('takes a single commit of cards made by another tool', () => {
    pushBranch('cards', ['TScard-light.png'], { orphan: true })
    publish('mine')

    expect(files().sort()).toEqual([...CARDS, 'TScard-light.png'].sort())
    expect(history()).toBe('1')
  })

  it('refuses a branch with other files', () => {
    const theirs = pushBranch('cards', [CARDS[0], 'index.html'], {
      orphan: true
    })

    expect(() => publish('mine')).toThrow(
      'Error publishing the cards on branch cards: the branch already exists and holds other files than cards ("index.html")'
    )
    expect(tip()).toBe(theirs)
  })

  it('refuses a symlink named like a card', () => {
    run(ws, 'switch', '-q', '--orphan', 'cards')
    fs.symlinkSync('/etc/hosts', path.join(ws, 'TScard-light.png'))
    run(ws, 'add', '-A')
    run(ws, ...IDENTITY, 'commit', '-qm', 'link')
    run(ws, 'push', '-q', 'origin', 'cards')
    run(ws, 'switch', '-q', 'main')

    expect(() => publish('mine')).toThrow('holds other files than cards')
  })

  it.each([false, true])('refuses a history, shallow: %s', shallow => {
    run(ws, 'rm', '-q', 'README.md')
    const theirs = pushBranch('cards', CARDS)
    run(ws, 'update-ref', '-d', 'refs/remotes/origin/cards')
    if (shallow) {
      fs.rmSync(ws, { recursive: true })
      run(tmp, 'clone', '-q', '--depth=1', `file://${remote}`, ws)
    }

    expect(() => publish('mine')).toThrow(
      'the branch already exists and has a history, which would be lost'
    )
    expect(tip()).toBe(theirs)
  })

  it('updates the branch from a shallow checkout, which stays shallow', () => {
    publish('first')
    fs.rmSync(ws, { recursive: true })
    run(tmp, 'clone', '-q', '--depth=1', `file://${remote}`, ws)
    publish('second')

    expect(content(CARDS[0])).toBe('second TScard-light.png')
    expect(history()).toBe('1')
    expect(run(ws, 'rev-parse', '--is-shallow-repository')).toBe('true')
  })

  it('refuses the default branch', () => {
    const main = tip('main')
    run(ws, 'switch', '-qc', 'work')

    expect(() => publish('mine', { cardBranch: 'main' })).toThrow(
      'it is the default branch'
    )
    expect(tip('main')).toBe(main)
  })

  it('does not overwrite a branch that moved meanwhile', () => {
    publish('first')
    const real = childProcess.execFileSync
    let theirs
    const spy = vi
      .spyOn(childProcess, 'execFileSync')
      .mockImplementation((command, args, options) => {
        if (args.includes('commit-tree') && !theirs) {
          theirs = 'pending'
          const tree = real('git', ['rev-parse', 'main^{tree}'], {
            cwd: remote,
            encoding: 'utf8'
          }).trim()
          theirs = real(
            'git',
            [...IDENTITY, 'commit-tree', tree, '-m', 'theirs'],
            { cwd: remote, encoding: 'utf8' }
          ).trim()
          real('git', ['update-ref', 'refs/heads/cards', theirs], {
            cwd: remote
          })
        }
        return real(command, args, options)
      })
    try {
      // The new commit is checked like any other: it is not made of cards.
      expect(() => publish('second')).toThrow('holds other files than cards')
    } finally {
      spy.mockRestore()
    }
    expect(tip()).toBe(theirs)
  })

  // Runs `move` on the remote before each push, as someone else would.
  function publishWhileMoving(text, move) {
    const real = childProcess.execFileSync
    let pushes = 0
    const spy = vi
      .spyOn(childProcess, 'execFileSync')
      .mockImplementation((command, args, options) => {
        if (args.includes('push')) move((pushes += 1), real)
        return real(command, args, options)
      })
    try {
      publish(text)
    } finally {
      spy.mockRestore()
    }
    return pushes
  }

  // Another run publishes its card: a new single commit on the branch.
  function otherCard(name, real) {
    const git = (args, input) =>
      real('git', [...IDENTITY, ...args], {
        cwd: remote,
        encoding: 'utf8',
        input
      }).trim()
    const blob = git(['hash-object', '-w', '--stdin'], name)
    const tree = git(['mktree'], `100644 blob ${blob}\t${name}\n`)
    git([
      'update-ref',
      'refs/heads/cards',
      git(['commit-tree', tree, '-m', 'o'])
    ])
  }

  it('starts over when the branch moved between the read and the push', () => {
    publish('first')
    const pushes = publishWhileMoving('second', (count, real) => {
      if (count === 1) otherCard('TScard-light.svg', real)
    })

    expect(pushes).toBe(2)
    expect(files().sort()).toEqual([...CARDS, 'TScard-light.svg'].sort())
    expect(content(CARDS[0])).toBe('second TScard-light.png')
    expect(history()).toBe('1')
    expect(core.info).toHaveBeenCalledWith(
      'The branch refs/heads/cards moved during the run, trying again.'
    )
  })

  it('stops after 3 pushes when the branch keeps moving', () => {
    let pushes = 0

    expect(() =>
      publishWhileMoving('mine', (count, real) => {
        pushes = count
        otherCard(`TScard-${count % 2 ? 'light' : 'dark'}.svg`, real)
      })
    ).toThrow('git push failed')
    expect(pushes).toBe(3)
  })

  it('pushes once when the remote refuses for another reason', () => {
    publish('first')
    fs.writeFileSync(
      path.join(remote, 'hooks', 'pre-receive'),
      '#!/bin/sh\nexit 1\n',
      { mode: 0o755 }
    )
    let pushes = 0

    expect(() =>
      publishWhileMoving('second', count => (pushes = count))
    ).toThrow('git push failed')
    expect(pushes).toBe(1)
  })

  it('keeps the error of the push when origin cannot be read again', () => {
    publish('first')
    fs.writeFileSync(
      path.join(remote, 'hooks', 'pre-receive'),
      '#!/bin/sh\nmv HEAD HEAD.gone\nexit 1\n',
      { mode: 0o755 }
    )

    expect(() => publish('second')).toThrow('git push failed')
    expect(fs.existsSync(path.join(remote, 'HEAD.gone'))).toBe(true)
    expect(core.debug).toHaveBeenCalledWith(
      expect.stringContaining('Could not read the branch again: ')
    )
  })

  it('does not take its own commit for a move, with several push URLs', () => {
    publish('first')
    const mirror = path.join(tmp, 'mirror.git')
    run(tmp, 'clone', '-q', '--bare', remote, mirror)
    fs.writeFileSync(
      path.join(mirror, 'hooks', 'pre-receive'),
      '#!/bin/sh\nexit 1\n',
      { mode: 0o755 }
    )
    run(ws, 'remote', 'set-url', '--add', '--push', 'origin', remote)
    run(ws, 'remote', 'set-url', '--add', '--push', 'origin', mirror)

    expect(() => publish('second')).toThrow('git push failed')
    expect(content(CARDS[0])).toBe('second TScard-light.png')
    // Only the first push says something.
    expect(core.info.mock.calls).toEqual([
      ['Pushed the cards to branch cards.']
    ])
  })

  it('works next to the branch input', () => {
    run(ws, 'push', '-q', 'origin', 'main:stats')
    const restore = switchToBranch('stats')
    publish('first')
    restore()

    expect(content(CARDS[0])).toBe('first TScard-light.png')
    expect(tip('stats')).toBe(tip('main'))
    expect(run(ws, 'status', '--porcelain')).toBe('')
  })

  it('refuses a token for a remote it does not apply to', () => {
    expect(() => publish('x', { token: 'secret' })).toThrow(
      'the token input only works with an HTTPS remote'
    )
  })

  it('refuses a card-path outside the repository', () => {
    expect(() => publish('x', { cards: ['../TScard-light.png'] })).toThrow(
      'card-path must stay inside the repository'
    )
  })
})

describe('what the publication says', () => {
  it('tells whether the cards were pushed', () => {
    publish('first')
    publish('first')

    expect(core.info.mock.calls).toEqual([
      ['Pushed the cards to branch cards.'],
      ['The cards on branch cards did not change.']
    ])
  })
})

describe('assertCardBranch', () => {
  it('accepts a branch that does not exist', () => {
    expect(() => assertCardBranch('cards')).not.toThrow()
  })

  it('refuses the checked out branch', () => {
    run(ws, 'switch', '-qc', 'work')

    expect(() => assertCardBranch('work')).toThrow(
      'Error publishing the cards on branch work: it is the checked out branch'
    )
  })

  it.each(['pull_request', 'pull_request_target'])('refuses %s', event => {
    process.env.GITHUB_EVENT_NAME = event

    expect(() => assertCardBranch('cards')).toThrow(
      `the card-branch input cannot be used in a ${event} workflow`
    )
  })

  it('refuses a name that git would read as an option', () => {
    expect(() => assertCardBranch('--mirror')).toThrow(
      'card-branch must be a valid git branch name'
    )
  })
})

describe('cardBranchLink', () => {
  const linkOf = (url, branch = 'cards', file = CARDS[0]) => {
    run(ws, 'remote', 'set-url', 'origin', url)
    return cardBranchLink(branch, file)
  }
  const LINK = 'https://github.com/me/my.repo/raw/cards/images/TScard-light.png'

  it.each([
    'https://github.com/me/my.repo',
    'https://github.com/me/my.repo.git',
    'https://x-access-token:secret@github.com/me/my.repo/',
    'git@github.com:me/my.repo.git',
    'work-alias:me/my.repo.git',
    'ssh://git@ssh.github.com:443/me/my.repo.git'
  ])('comes from origin: %s', url => {
    expect(linkOf(url)).toBe(LINK)
  })

  it('uses the server of GitHub Enterprise', () => {
    process.env.GITHUB_SERVER_URL = 'https://ghe.example.com'
    const link = LINK.replace('github.com', 'ghe.example.com')
    expect(linkOf('https://ghe.example.com/me/my.repo')).toBe(link)
    expect(linkOf('git@ghe.example.com:me/my.repo.git')).toBe(link)
  })

  it('falls back to the repository of the workflow', () => {
    expect(linkOf(remote)).toBe(
      'https://github.com/octocat/octocat/raw/cards/images/TScard-light.png'
    )
  })

  it('escapes what would break the link, but not the slashes', () => {
    const url = 'https://github.com/me/my.repo'
    expect(linkOf(url, 'my/cards#1"', 'a (b)/TScard-dark.svg')).toBe(
      'https://github.com/me/my.repo/raw/my/cards%231%22/a%20%28b%29/TScard-dark.svg'
    )
  })
})

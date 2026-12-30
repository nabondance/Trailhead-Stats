/**
 * Runs the real git commands against a throwaway repository and a local bare
 * remote, so what is committed and pushed is checked, not just mocked calls.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import childProcess from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import * as core from '@actions/core'
import {
  updateStatsOnFile,
  pushUpdatedFile,
  switchToBranch,
  workspacePath,
  linkFromDisplayFile,
  git,
  gitPath
} from '../src/updateFile.js'

vi.mock('@actions/core')

// Captured before any spy, to call through to the real git.
const realExecFileSync = childProcess.execFileSync

const TAGGED = 'Intro\n<!--TH_Stats:start-->\nold\n<!--TH_Stats:end-->\nOutro\n'
const ENV_KEYS = [
  'GITHUB_WORKSPACE',
  'GITHUB_REF',
  'GITHUB_SERVER_URL',
  'GIT_CONFIG_GLOBAL',
  'GIT_CONFIG_NOSYSTEM',
  'GIT_CONFIG_COUNT',
  'GIT_CONFIG_KEY_0',
  'GIT_CONFIG_VALUE_0',
  'GITHUB_TOKEN',
  'INPUT_TOKEN',
  'GIT_SSL_NO_VERIFY',
  'GITHUB_EVENT_NAME'
]
const savedEnv = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]))

let tmp, ws, remote, globalConfig

const run = (cwd, ...args) =>
  childProcess.execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
const remoteLog = () => run(remote, 'log', '--format=%an|%s', 'main')
const remoteFiles = () =>
  run(remote, 'show', '--name-only', '--format=', 'main').split('\n')
const write = (file, content) => {
  fs.mkdirSync(path.dirname(path.join(ws, file)), { recursive: true })
  fs.writeFileSync(path.join(ws, file), content)
}

beforeEach(() => {
  vi.clearAllMocks()
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'th-update-')))
  ws = path.join(tmp, 'ws')
  remote = path.join(tmp, 'remote.git')
  // Keep the developer's git config (signing, identity...) out of the test.
  globalConfig = path.join(tmp, 'gitconfig')
  fs.writeFileSync(globalConfig, '')
  process.env.GIT_CONFIG_GLOBAL = globalConfig
  process.env.GIT_CONFIG_NOSYSTEM = '1'
  delete process.env.GIT_CONFIG_COUNT
  delete process.env.GITHUB_TOKEN
  delete process.env.INPUT_TOKEN
  delete process.env.GIT_SSL_NO_VERIFY
  // CI runs these tests in a pull_request workflow.
  delete process.env.GITHUB_EVENT_NAME

  run(tmp, 'init', '-q', '--bare', '-b', 'main', remote)
  run(tmp, 'init', '-q', '-b', 'main', ws)
  write('README.md', TAGGED)
  run(ws, 'add', '.')
  run(ws, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init')
  run(ws, 'remote', 'add', 'origin', remote)
  run(ws, 'push', '-q', 'origin', 'main')

  process.env.GITHUB_WORKSPACE = ws
  process.env.GITHUB_REF = 'refs/heads/main'
})

afterEach(() => {
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe('updateStatsOnFile', () => {
  it('replaces the content between the tags', () => {
    updateStatsOnFile('README.md', 'new stats')

    expect(fs.readFileSync(path.join(ws, 'README.md'), 'utf8')).toBe(
      'Intro\n<!--TH_Stats:start-->\nnew stats\n<!--TH_Stats:end-->\nOutro\n'
    )
  })

  it('throws and leaves the file alone when the tags are missing', () => {
    write('README.md', 'No tags here')

    expect(() => updateStatsOnFile('README.md', 'new stats')).toThrow(
      'Error updating README.md: Start or end tag not found in README.md'
    )
    expect(fs.readFileSync(path.join(ws, 'README.md'), 'utf8')).toBe(
      'No tags here'
    )
  })

  it('refuses a display-file outside the repository', () => {
    fs.writeFileSync(path.join(tmp, 'outside.md'), TAGGED)

    expect(() => updateStatsOnFile('../outside.md', 'x')).toThrow(
      'display-file must stay inside the repository, got: ../outside.md'
    )
    expect(fs.readFileSync(path.join(tmp, 'outside.md'), 'utf8')).toBe(TAGGED)
  })

  it('refuses a dangling symlink out of the repository', () => {
    fs.symlinkSync(path.join(tmp, 'nowhere.md'), path.join(ws, 'dangling.md'))

    expect(() => workspacePath('dangling.md', 'card-path')).toThrow(
      'card-path must stay inside the repository, got: dangling.md'
    )
  })

  it('refuses a display-file reached through a symlink into .git', () => {
    const config = path.join(ws, '.git', 'description')
    fs.writeFileSync(config, TAGGED)
    fs.symlinkSync('.git', path.join(ws, 'docs'))

    expect(() => updateStatsOnFile('docs/description', 'x')).toThrow(
      'display-file must not point inside the .git folder, got: docs/description'
    )
    expect(fs.readFileSync(config, 'utf8')).toBe(TAGGED)
  })

  it('refuses a display-file reached through a symlink out of the repository', () => {
    fs.mkdirSync(path.join(tmp, 'elsewhere'))
    fs.writeFileSync(path.join(tmp, 'elsewhere', 'README.md'), TAGGED)
    fs.symlinkSync(path.join(tmp, 'elsewhere'), path.join(ws, 'link'))

    expect(() => updateStatsOnFile('link/README.md', 'x')).toThrow(
      'display-file must stay inside the repository'
    )
  })
})

describe('workspacePath', () => {
  it.each(['./', '.', 'TS-cards', './TS-cards/new/dir', 'a/../b'])(
    'accepts %s',
    p => {
      expect(workspacePath(p, 'card-path')).toBe(path.resolve(ws, p))
    }
  )

  it.each(['..', '../x', '/etc', 'a/../../x'])('rejects %s', p => {
    expect(() => workspacePath(p, 'card-path')).toThrow(
      `card-path must stay inside the repository, got: ${p}`
    )
  })

  it.each(['.git', '.git/refs/heads', './.git/new/dir', 'a/../.git/hooks'])(
    'rejects the .git folder: %s',
    p => {
      expect(() => workspacePath(p, 'card-path')).toThrow(
        `card-path must not point inside the .git folder, got: ${p}`
      )
    }
  )

  it.each(['cards', 'cards/TScard-light.png', 'cards/new/dir'])(
    'rejects a symlink into .git, as a branch could commit it: %s',
    p => {
      fs.symlinkSync('.git/refs/heads', path.join(ws, 'cards'))

      expect(() => workspacePath(p, 'card-path')).toThrow(
        `card-path must not point inside the .git folder, got: ${p}`
      )
    }
  )

  it('rejects a git dir moved out of .git', () => {
    // `git init --separate-git-dir` inside the workspace: .git is a file.
    const inside = path.join(ws, 'gitdir')
    run(ws, 'init', '-q', `--separate-git-dir=${inside}`)
    fs.symlinkSync('gitdir/refs', path.join(ws, 'cards'))

    expect(() => workspacePath('cards', 'card-path')).toThrow(
      'card-path must not point inside the .git folder, got: cards'
    )
  })

  it.each(['.github', '.gitignore', 'x/.git-cards', '.gitx'])(
    'accepts a name that only starts like .git: %s',
    p => {
      expect(workspacePath(p, 'card-path')).toBe(path.resolve(ws, p))
    }
  )

  it('still guards .git outside a repository', () => {
    fs.rmSync(path.join(ws, '.git'), { recursive: true, force: true })
    fs.mkdirSync(path.join(ws, '.git'))

    expect(() => workspacePath('.git/x', 'card-path')).toThrow(
      'card-path must not point inside the .git folder, got: .git/x'
    )
    expect(workspacePath('images', 'card-path')).toBe(path.join(ws, 'images'))
  })
})

describe('linkFromDisplayFile', () => {
  it.each([
    ['README.md', 'images/TScard-light.png', 'images/TScard-light.png'],
    ['docs/README.md', 'docs/images/c.png', 'images/c.png'],
    ['docs/README.md', 'images/c.png', '../images/c.png']
  ])('from %s to %s is %s', (display, card, link) => {
    write(display, TAGGED)

    expect(linkFromDisplayFile(display, path.join(ws, card))).toBe(link)
  })

  it('follows an in-repository folder symlink for both ends', () => {
    write('site/docs/README.md', TAGGED)
    fs.symlinkSync('site/docs', path.join(ws, 'docs'))
    fs.mkdirSync(path.join(ws, 'site/docs/images'))

    expect(
      linkFromDisplayFile(
        'docs/README.md',
        path.join(ws, 'docs/images/TScard-light.png')
      )
    ).toBe('images/TScard-light.png')
  })

  it('is relative to the target of a symlinked display file', () => {
    write('docs/README.md', TAGGED)
    fs.rmSync(path.join(ws, 'README.md'))
    fs.symlinkSync('docs/README.md', path.join(ws, 'README.md'))

    expect(linkFromDisplayFile('README.md', path.join(ws, 'docs/c.png'))).toBe(
      'c.png'
    )
  })
})

describe('pushUpdatedFile', () => {
  it('commits only the display file and the card images', () => {
    write('README.md', 'updated')
    write('TS-cards/TScard-light.png', 'light')
    write('TS-cards/TScard-dark.png', 'dark')
    write('TS-cards/other.png', 'not a card')
    write('junk.txt', 'untracked junk')

    pushUpdatedFile('README.md', [
      'TS-cards/TScard-light.png',
      'TS-cards/TScard-dark.png'
    ])

    expect(remoteLog().split('\n')[0]).toBe(
      'Trailhead-Stats|Update Trailhead Stats in README.md'
    )
    expect(remoteFiles().sort()).toEqual([
      'README.md',
      'TS-cards/TScard-dark.png',
      'TS-cards/TScard-light.png'
    ])
    // The identity is per command: no global git config is written.
    expect(fs.readFileSync(globalConfig, 'utf8')).toBe('')
    expect(run(ws, 'remote', 'get-url', 'origin')).toBe(remote)
  })

  it('commits the cards when card-path is the repository root', () => {
    write('TScard-light.png', 'light')
    write('TScard-dark.png', 'dark')
    write('junk.txt', 'untracked junk')

    pushUpdatedFile('README.md', ['./TScard-light.png', './TScard-dark.png'])

    expect(remoteFiles().sort()).toEqual([
      'TScard-dark.png',
      'TScard-light.png'
    ])
  })

  it('skips card files that do not exist', () => {
    write('README.md', 'updated')

    pushUpdatedFile('README.md', ['images/TScard-light.png'])

    expect(remoteFiles()).toEqual(['README.md'])
  })

  it('does not commit when nothing changed', () => {
    pushUpdatedFile('README.md', [])

    expect(remoteLog()).toBe('t|init')
  })

  it('pushes to the branch the workflow runs on', () => {
    run(ws, 'checkout', '-q', '-b', 'stats/profile')
    // GITHUB_REF still says main: the checked-out branch wins.
    write('README.md', 'updated')

    pushUpdatedFile('README.md', [])

    expect(run(remote, 'log', '--format=%s', '-1', 'stats/profile')).toBe(
      'Update Trailhead Stats in README.md'
    )
    expect(remoteLog()).toBe('t|init')
  })

  it('pushes to the real branch when a tag has the same name', () => {
    run(ws, 'tag', 'main')
    write('README.md', 'updated')

    pushUpdatedFile('README.md', [])

    expect(run(remote, 'for-each-ref', '--format=%(refname)')).toBe(
      'refs/heads/main'
    )
    expect(run(remote, 'log', '--format=%s', '-1', 'refs/heads/main')).toBe(
      'Update Trailhead Stats in README.md'
    )
  })

  it('commits the target of a symlinked display file', () => {
    write('docs/README.md', TAGGED)
    fs.rmSync(path.join(ws, 'README.md'))
    fs.symlinkSync('docs/README.md', path.join(ws, 'README.md'))
    run(ws, 'add', '.')
    run(
      ws,
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@t',
      'commit',
      '-qm',
      'link'
    )

    updateStatsOnFile('README.md', 'new stats')
    pushUpdatedFile('README.md', [])

    expect(remoteFiles()).toEqual(['docs/README.md'])
    expect(run(remote, 'show', 'main:docs/README.md')).toContain('new stats')
  })

  it('reads a display-file with a leading slash from the repository', () => {
    write('docs/README.md', TAGGED)

    updateStatsOnFile('/docs/README.md', 'new stats')
    pushUpdatedFile('/docs/README.md', [])

    expect(fs.readFileSync(path.join(ws, 'docs/README.md'), 'utf8')).toContain(
      'new stats'
    )
    expect(remoteFiles()).toEqual(['docs/README.md'])
  })

  it('keeps an absolute display-file that is inside the repository', () => {
    updateStatsOnFile(path.join(ws, 'README.md'), 'new stats')

    expect(fs.readFileSync(path.join(ws, 'README.md'), 'utf8')).toContain(
      'new stats'
    )
  })

  it('uses a custom commit message with the {file} placeholder', () => {
    write('docs/README.md', TAGGED)
    run(ws, 'add', '.')
    run(
      ws,
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@t',
      'commit',
      '-qm',
      'docs'
    )
    write('docs/README.md', 'updated')

    pushUpdatedFile('docs/README.md', [], '', 'chore: {file} and {file} {x}')

    expect(remoteLog().split('\n')[0]).toBe(
      'Trailhead-Stats|chore: docs/README.md and docs/README.md {x}'
    )
  })

  it('does not expand $ patterns of a file name into the message', () => {
    write('$&.md', TAGGED)
    run(ws, 'add', '.')
    run(ws, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'add')
    write('$&.md', 'updated')

    pushUpdatedFile('$&.md', [], '', 'Update {file}')

    expect(remoteLog().split('\n')[0]).toBe('Trailhead-Stats|Update $&.md')
  })

  // execFileSync without a shell, and the message is the value of -m: git
  // stores it verbatim, never runs or parses it as an option.
  it.each([
    '--amend',
    '-n',
    `it's "quoted" \\ 'single'`,
    '$(touch pwned)',
    '`touch pwned`',
    '; touch pwned #',
    '# not a comment'
  ])('commits an injection-shaped message verbatim (%s)', message => {
    write('README.md', 'updated')

    pushUpdatedFile('README.md', [], '', message)

    expect(run(remote, 'log', '-1', '--format=%B', 'main')).toBe(message)
    expect(run(remote, 'rev-list', '--count', 'main')).toBe('2')
    expect(fs.existsSync(path.join(ws, 'pwned'))).toBe(false)
    expect(fs.existsSync(path.join(process.cwd(), 'pwned'))).toBe(false)
  })

  it('keeps a runner path out of the commit message', () => {
    write('README.md', 'updated')

    pushUpdatedFile(path.join(ws, 'README.md'), [])

    expect(remoteLog().split('\n')[0]).toBe(
      'Trailhead-Stats|Update Trailhead Stats in README.md'
    )
  })

  it('refuses a leading-slash display-file that climbs out', () => {
    expect(() => updateStatsOnFile('/../outside.md', 'x')).toThrow(
      'display-file must stay inside the repository'
    )
  })

  it('succeeds on a detached HEAD when nothing changed', () => {
    run(ws, 'checkout', '-q', '--detach')

    expect(() => pushUpdatedFile('README.md', [])).not.toThrow()
    expect(remoteLog()).toBe('t|init')
  })

  it('does not commit when staged changes cancel out', () => {
    write('README.md', 'staged by an earlier step')
    run(ws, 'add', 'README.md')
    write('README.md', TAGGED)

    expect(() => pushUpdatedFile('README.md', [])).not.toThrow()
    expect(remoteLog()).toBe('t|init')
  })

  it('reports an ignored card instead of silently skipping it', () => {
    write('.gitignore', 'cards/\n')
    run(ws, 'add', '.gitignore')
    run(
      ws,
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@t',
      'commit',
      '-qm',
      'ignore'
    )
    run(ws, 'push', '-q', 'origin', 'main')
    write('cards/TScard-light.png', 'light')

    expect(() =>
      pushUpdatedFile('README.md', ['cards/TScard-light.png'])
    ).toThrow('git add failed')
  })

  it('refuses to commit from a detached HEAD (pull request, tag)', () => {
    run(ws, 'checkout', '-q', '--detach')
    write('README.md', 'updated')

    expect(() => pushUpdatedFile('README.md', [])).toThrow(
      'Error pushing changes: cannot commit from a detached HEAD'
    )
    expect(run(ws, 'log', '--format=%s', '-1')).toBe('init')
    expect(remoteLog()).toBe('t|init')
  })

  it('reports a real git error instead of a detached HEAD', () => {
    const plain = path.join(tmp, 'plain')
    fs.mkdirSync(plain)
    fs.writeFileSync(path.join(plain, 'README.md'), TAGGED)
    // Keep git from finding a repository in a parent folder.
    process.env.GIT_CEILING_DIRECTORIES = tmp
    process.env.GITHUB_WORKSPACE = plain

    let message = ''
    try {
      pushUpdatedFile('README.md', [])
    } catch (error) {
      message = error.message
    }
    delete process.env.GIT_CEILING_DIRECTORIES

    expect(message).toContain('git status failed: fatal: not a git')
    expect(message).not.toContain('detached')
  })

  it('leaves files staged by earlier steps out of the commit', () => {
    write('other.txt', 'staged elsewhere')
    run(ws, 'add', 'other.txt')
    write('README.md', 'updated')

    pushUpdatedFile('README.md', [])

    expect(remoteFiles()).toEqual(['README.md'])
    expect(run(ws, 'diff', '--cached', '--name-only')).toBe('other.txt')
  })

  it('does not commit when only unrelated files are staged', () => {
    write('other.txt', 'staged elsewhere')
    run(ws, 'add', 'other.txt')

    pushUpdatedFile('README.md', [])

    expect(remoteLog()).toBe('t|init')
  })

  it('treats glob characters in paths literally', () => {
    write('cards/TScard-light.png', 'light')
    write('cards/TScard-dark.png', 'dark')
    write('[cards]/x.md', TAGGED)
    run(ws, 'add', '.')
    run(ws, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'add')
    write('cards/TScard-light.png', 'light 2')
    write('[cards]/x.md', 'updated')

    pushUpdatedFile('[cards]/x.md', ['*/TScard-light.png'])

    expect(remoteFiles()).toEqual(['[cards]/x.md'])
  })

  it('never runs input values through a shell', () => {
    const name = 'stats $(touch pwned) `touch pwned2`; touch pwned3.md'
    write(name, TAGGED)
    run(ws, 'add', '--', name)
    run(ws, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'add')
    write(name, 'updated')

    pushUpdatedFile(name, [])

    for (const file of ['pwned', 'pwned2', 'pwned3.md']) {
      expect(fs.existsSync(path.join(ws, file))).toBe(false)
    }
    expect(remoteFiles()).toEqual([name])
  })

  it('refuses card files outside the repository', () => {
    expect(() => pushUpdatedFile('README.md', ['../TScard-light.png'])).toThrow(
      'card-path must stay inside the repository, got: ../TScard-light.png'
    )
  })

  describe('with a token', () => {
    const token = 'ghs_secret123'
    const basic = Buffer.from(`x-access-token:${token}`).toString('base64')
    let execFileSync

    // A token needs an HTTPS origin: keep that URL, and deliver the real push
    // to the local bare remote.
    beforeEach(() => {
      run(ws, 'remote', 'set-url', 'origin', 'https://github.com/o/r.git')
      execFileSync = vi
        .spyOn(childProcess, 'execFileSync')
        .mockImplementation((cmd, args, options) =>
          realExecFileSync(
            cmd,
            args.includes('push')
              ? args.map(arg => (arg === 'origin' ? remote : arg))
              : args,
            options
          )
        )
    })
    afterEach(() => execFileSync.mockRestore())

    const pushCall = () =>
      execFileSync.mock.calls.find(
        ([cmd, args]) => cmd === 'git' && args.includes('push')
      )

    it('sends it as the only Authorization header, through the environment', () => {
      process.env.GITHUB_SERVER_URL = 'https://ghe.example.com/'
      run(ws, 'remote', 'set-url', 'origin', 'https://ghe.example.com/o/r.git')
      write('README.md', 'updated')

      pushUpdatedFile('README.md', [], token)

      const [, args, options] = pushCall()
      // Hooks are off for this push: they would inherit the token.
      expect(args).toEqual([
        '-c',
        'core.hooksPath=/dev/null',
        'push',
        'origin',
        'HEAD:refs/heads/main'
      ])
      expect(
        JSON.stringify(execFileSync.mock.calls.map(c => c[1]))
      ).not.toContain(basic)
      expect(options.env).toMatchObject({
        GIT_CONFIG_COUNT: '2',
        GIT_CONFIG_KEY_0: 'http.https://ghe.example.com/.extraheader',
        GIT_CONFIG_VALUE_0: '',
        GIT_CONFIG_KEY_1: 'http.https://ghe.example.com/.extraheader',
        GIT_CONFIG_VALUE_1: `AUTHORIZATION: basic ${basic}`
      })
      expect(core.setSecret).toHaveBeenCalledWith(token)
      expect(core.setSecret).toHaveBeenCalledWith(basic)
    })

    it('keeps config entries already passed through the environment', () => {
      process.env.GIT_CONFIG_COUNT = '1'
      process.env.GIT_CONFIG_KEY_0 = 'core.autocrlf'
      process.env.GIT_CONFIG_VALUE_0 = 'false'
      write('README.md', 'updated')

      pushUpdatedFile('README.md', [], token)

      expect(pushCall()[2].env).toMatchObject({
        GIT_CONFIG_COUNT: '3',
        GIT_CONFIG_KEY_0: 'core.autocrlf',
        GIT_CONFIG_KEY_1: 'http.https://github.com/.extraheader',
        GIT_CONFIG_KEY_2: 'http.https://github.com/.extraheader'
      })
    })

    it.each(['pre-commit', 'commit-msg', 'post-commit', 'pre-push'])(
      'does not run a %s hook that could read the token',
      hook => {
        fs.writeFileSync(
          path.join(ws, '.git', 'hooks', hook),
          `#!/bin/sh\nenv > "${path.join(tmp, 'leak')}"\n`,
          { mode: 0o755 }
        )
        write('README.md', 'updated')

        pushUpdatedFile('README.md', [], token)

        expect(fs.existsSync(path.join(tmp, 'leak'))).toBe(false)
        expect(remoteFiles()).toEqual(['README.md'])
      }
    )

    it('keeps tokens out of the environment of every git command', () => {
      process.env.GITHUB_TOKEN = 'env-token'
      process.env.INPUT_TOKEN = token
      write('README.md', 'updated')

      pushUpdatedFile('README.md', [], token)

      const gitCalls = execFileSync.mock.calls.filter(([cmd]) => cmd === 'git')
      expect(gitCalls.length).toBeGreaterThan(3)
      for (const [, , options] of gitCalls) {
        expect(options.env.GITHUB_TOKEN).toBeUndefined()
        expect(options.env.INPUT_TOKEN).toBeUndefined()
      }
    })

    it('refuses an LFS-tracked card before changing anything', () => {
      write('.gitattributes', '*.png filter=lfs diff=lfs merge=lfs -text\n')
      run(ws, 'add', '.gitattributes')
      run(
        ws,
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@t',
        'commit',
        '-qm',
        'lfs'
      )
      write('TScard-light.png', 'light')

      expect(() =>
        pushUpdatedFile('README.md', ['TScard-light.png'], token)
      ).toThrow('tracked by Git LFS')
      expect(run(ws, 'log', '--format=%s', '-1')).toBe('lfs')
      expect(run(ws, 'diff', '--cached', '--name-only')).toBe('')
    })

    it('refuses an unpushed commit with an LFS file', () => {
      write('.gitattributes', '*.bin filter=lfs diff=lfs merge=lfs -text\n')
      write('data.bin', 'binary')
      run(ws, 'add', '.')
      run(
        ws,
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@t',
        'commit',
        '-qm',
        'lfs'
      )
      write('README.md', 'updated')

      expect(() => pushUpdatedFile('README.md', [], token)).toThrow(
        'this push includes files tracked by Git LFS'
      )
      expect(run(ws, 'log', '--format=%s', '-1')).toBe('lfs')
      expect(remoteLog()).toBe('t|init')
    })

    it('commits the first file of an unborn branch', () => {
      run(ws, 'checkout', '-q', '--orphan', 'stats')
      run(ws, 'rm', '-rfq', '--cached', '.')
      write('README.md', TAGGED)

      pushUpdatedFile('README.md', [], token)

      expect(run(remote, 'log', '--format=%s', 'stats')).toBe(
        'Update Trailhead Stats in README.md'
      )
    })

    const failGit = subcommand =>
      execFileSync.mockImplementation((cmd, args, options) => {
        if (args[0] === subcommand) {
          throw Object.assign(new Error('failed'), {
            status: 128,
            stderr: 'fatal: broken repository'
          })
        }
        return realExecFileSync(cmd, args, options)
      })

    it('reports a real error while reading the branch', () => {
      failGit('symbolic-ref')
      write('README.md', 'updated')

      expect(() => pushUpdatedFile('README.md', [], token)).toThrow(
        'git symbolic-ref failed: fatal: broken repository'
      )
    })

    it('reports a real error while listing unpushed commits', () => {
      failGit('rev-parse')
      write('README.md', 'updated')

      expect(() => pushUpdatedFile('README.md', [], token)).toThrow(
        'git rev-parse failed: fatal: broken repository'
      )
      expect(run(ws, 'log', '--format=%s', '-1')).toBe('init')
    })

    it('refuses a HEAD that points outside refs/heads', () => {
      run(ws, 'symbolic-ref', 'HEAD', 'refs/custom/stats')
      write('README.md', 'updated')

      expect(() => pushUpdatedFile('README.md', [], token)).toThrow(
        'cannot push to refs/custom/stats: HEAD is not on a branch'
      )
    })

    it('works with a file named HEAD at the repository root', () => {
      write('HEAD', 'not a revision')
      write('README.md', 'updated')

      pushUpdatedFile('README.md', [], token)

      expect(remoteFiles()).toEqual(['README.md'])
    })

    it('still pushes an unpushed commit without LFS files', () => {
      write('notes.txt', 'notes')
      run(ws, 'add', '.')
      run(
        ws,
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@t',
        'commit',
        '-qm',
        'notes'
      )
      write('README.md', 'updated')

      pushUpdatedFile('README.md', [], token)

      expect(
        run(remote, 'log', '--format=%s', '-2', 'main').split('\n')
      ).toEqual(['Update Trailhead Stats in README.md', 'notes'])
    })

    it.each([
      ['plain HTTP', 'http://github.com/o/r.git', 'origin uses plain HTTP'],
      [
        'another host',
        'https://gitlab.example/o/r.git',
        'origin is on another host'
      ]
    ])('refuses the token input with %s', (_label, url, message) => {
      run(ws, 'remote', 'set-url', 'origin', url)
      write('README.md', 'updated')

      expect(() => pushUpdatedFile('README.md', [], token)).toThrow(message)
      expect(run(ws, 'log', '--format=%s', '-1')).toBe('init')
    })

    it.each(['/tmp/remote.git', 'file:///tmp/remote.git'])(
      'refuses the token input with the local remote %s',
      url => {
        run(ws, 'remote', 'set-url', 'origin', url)
        write('README.md', 'updated')

        expect(() => pushUpdatedFile('README.md', [], token)).toThrow(
          'the token input only works with an HTTPS remote'
        )
        expect(run(ws, 'log', '--format=%s', '-1')).toBe('init')
      }
    )

    it('refuses the token when any push URL does not qualify', () => {
      run(
        ws,
        'remote',
        'set-url',
        '--add',
        '--push',
        'origin',
        'https://github.com/o/r.git'
      )
      run(ws, 'remote', 'set-url', '--add', '--push', 'origin', remote)
      write('README.md', 'updated')

      expect(() => pushUpdatedFile('README.md', [], token)).toThrow(
        'the token input only works with an HTTPS remote'
      )
      expect(run(ws, 'log', '--format=%s', '-1')).toBe('init')
    })

    it('removes git trace settings from a token push', () => {
      process.env.GIT_TRACE_CURL = path.join(tmp, 'trace')
      process.env.GIT_TRACE_REDACT = '0'
      process.env.GIT_CURL_VERBOSE = '1'
      write('README.md', 'updated')

      try {
        pushUpdatedFile('README.md', [], token)
      } finally {
        delete process.env.GIT_TRACE_CURL
        delete process.env.GIT_TRACE_REDACT
        delete process.env.GIT_CURL_VERBOSE
      }

      const { env } = pushCall()[2]
      expect(env.GIT_TRACE_CURL).toBeUndefined()
      expect(env.GIT_TRACE_REDACT).toBeUndefined()
      expect(env.GIT_CURL_VERBOSE).toBeUndefined()
    })

    it('leaves an env token unused for another host', () => {
      process.env.GITHUB_TOKEN = token
      run(ws, 'remote', 'set-url', 'origin', 'https://gitlab.example/o/r.git')
      execFileSync.mockImplementation((cmd, args, options) =>
        args.includes('push') ? '' : realExecFileSync(cmd, args, options)
      )
      write('README.md', 'updated')

      pushUpdatedFile('README.md', [], '')

      expect(pushCall()[2].env.GIT_CONFIG_COUNT).toBeUndefined()
    })

    it.each([
      'git@github.com:o/r.git',
      'github.com:o/r.git',
      'ssh://git@github.com/o/r.git',
      'git+ssh://git@github.com/o/r.git'
    ])('refuses the token input with the SSH remote %s', url => {
      run(ws, 'remote', 'set-url', 'origin', url)
      write('README.md', 'updated')

      expect(() => pushUpdatedFile('README.md', [], token)).toThrow(
        'the token input only works with an HTTPS remote'
      )
      expect(run(ws, 'log', '--format=%s', '-1')).toBe('init')
    })

    it('pushes with the SSH key when only an env token exists', () => {
      process.env.GITHUB_TOKEN = token
      run(ws, 'remote', 'set-url', 'origin', 'git@github.com:o/r.git')
      execFileSync.mockImplementation((cmd, args, options) =>
        args.includes('push') ? '' : realExecFileSync(cmd, args, options)
      )
      write('README.md', 'updated')

      pushUpdatedFile('README.md', [], '')

      const [, args, options] = pushCall()
      expect(args).toEqual(['push', 'origin', 'HEAD:refs/heads/main'])
      expect(options.env.GIT_CONFIG_COUNT).toBeUndefined()
    })

    it('ignores sslVerify=false set for another host', () => {
      run(ws, 'remote', 'set-url', 'origin', 'https://github.com/o/r.git')
      run(ws, 'config', 'http.https://git.corp.example/.sslVerify', 'false')
      execFileSync.mockImplementation((cmd, args, options) =>
        args.includes('push') ? '' : realExecFileSync(cmd, args, options)
      )
      write('README.md', 'updated')

      pushUpdatedFile('README.md', [], token)

      expect(pushCall()).toBeDefined()
    })

    it.each([
      ['http.sslVerify', 'false'],
      ['http.https://github.com/.sslVerify', 'no']
    ])('refuses to send it when %s is %s', (key, value) => {
      run(ws, 'remote', 'set-url', 'origin', 'https://github.com/o/r.git')
      run(ws, 'config', key, value)
      write('README.md', 'updated')

      expect(() => pushUpdatedFile('README.md', [], token)).toThrow(
        'refusing to send the token with TLS verification disabled'
      )
      expect(run(ws, 'log', '--format=%s', '-1')).toBe('init')
    })

    it('refuses to send it with GIT_SSL_NO_VERIFY', () => {
      process.env.GIT_SSL_NO_VERIFY = '1'
      write('README.md', 'updated')

      expect(() => pushUpdatedFile('README.md', [], token)).toThrow(
        'TLS verification disabled (GIT_SSL_NO_VERIFY)'
      )
    })

    it('accepts an explicit http.sslVerify=true', () => {
      run(ws, 'config', 'http.sslVerify', 'true')
      write('README.md', 'updated')

      pushUpdatedFile('README.md', [], token)

      expect(remoteFiles()).toEqual(['README.md'])
    })

    it('reports an invalid http.sslVerify instead of ignoring it', () => {
      run(ws, 'remote', 'set-url', 'origin', 'https://github.com/o/r.git')
      run(ws, 'config', 'http.sslVerify', 'maybe')
      write('README.md', 'updated')

      expect(() => pushUpdatedFile('README.md', [], token)).toThrow(
        'git config failed'
      )
    })

    it('keeps hooks when no token is injected (e.g. Git LFS pre-push)', () => {
      const hooks = path.join(ws, '.git', 'hooks')
      fs.writeFileSync(
        path.join(hooks, 'pre-push'),
        `#!/bin/sh\ntouch "${path.join(tmp, 'ran')}"\n`,
        { mode: 0o755 }
      )
      run(
        ws,
        'config',
        'http.https://github.com/.extraheader',
        'AUTHORIZATION: basic x'
      )
      write('README.md', 'updated')

      pushUpdatedFile('README.md', [], '')

      expect(fs.existsSync(path.join(tmp, 'ran'))).toBe(true)
    })

    it('falls back to a GITHUB_TOKEN in the env when checkout persisted nothing', () => {
      process.env.GITHUB_TOKEN = token
      write('README.md', 'updated')

      pushUpdatedFile('README.md', [], '')

      expect(pushCall()[2].env.GIT_CONFIG_VALUE_1).toBe(
        `AUTHORIZATION: basic ${basic}`
      )
    })

    it('falls back to the env token when the persisted header was cleared', () => {
      process.env.GITHUB_TOKEN = token
      run(
        ws,
        'config',
        'http.https://github.com/.extraheader',
        'AUTHORIZATION: basic x'
      )
      run(ws, 'config', '--add', 'http.https://github.com/.extraheader', '')
      write('README.md', 'updated')

      pushUpdatedFile('README.md', [], '')

      expect(pushCall()[2].env.GIT_CONFIG_VALUE_1).toBe(
        `AUTHORIZATION: basic ${basic}`
      )
    })

    it('keeps the persisted credentials over a GITHUB_TOKEN in the env', () => {
      process.env.GITHUB_TOKEN = token
      run(
        ws,
        'config',
        'http.https://github.com/.extraheader',
        'AUTHORIZATION: basic x'
      )
      write('README.md', 'updated')

      pushUpdatedFile('README.md', [], '')

      expect(pushCall()[2].env.GIT_CONFIG_COUNT).toBeUndefined()
    })

    it('refuses a token with a git too old for env config', () => {
      execFileSync.mockImplementation((cmd, args, options) =>
        args[0] === '--version'
          ? 'git version 2.30.2\n'
          : realExecFileSync(cmd, args, options)
      )
      write('README.md', 'updated')

      expect(() => pushUpdatedFile('README.md', [], token)).toThrow(
        'pushing with a token needs git 2.31 or newer, found 2.30'
      )
      // Checked before the commit: nothing is left behind.
      expect(run(ws, 'log', '--format=%s', '-1')).toBe('init')
      expect(remoteLog()).toBe('t|init')
    })

    it('uses the persisted credentials when the token is empty', () => {
      write('README.md', 'updated')

      pushUpdatedFile('README.md', [], '')

      const { env } = pushCall()[2]
      expect(env.GIT_CONFIG_COUNT).toBeUndefined()
      expect(JSON.stringify(env)).not.toContain('extraheader')
      expect(core.setSecret).not.toHaveBeenCalled()
    })

    it('reports a failed push without the token or the command', () => {
      fs.rmSync(remote, { recursive: true, force: true })
      write('README.md', 'updated')

      let message = ''
      try {
        pushUpdatedFile('README.md', [], token)
      } catch (error) {
        message = error.message
      }

      expect(message).toMatch(/^Error pushing changes: git push failed: /)
      expect(message).not.toContain(token)
      expect(message).not.toContain(basic)
      expect(message).not.toContain('extraheader')
    })
  })
})

describe('switchToBranch', () => {
  const STATS_README =
    'Stats branch\n<!--TH_Stats:start-->\nold\n<!--TH_Stats:end-->\n'
  const commit = (cwd, message) =>
    run(
      cwd,
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@t',
      'commit',
      '-qm',
      message
    )
  const head = () => run(ws, 'symbolic-ref', '--short', 'HEAD')
  const remoteBranchFiles = branch =>
    run(remote, 'ls-tree', '-r', '--name-only', branch).split('\n')

  // Creates the branch on origin only, as a fresh checkout of main sees it.
  function seedRemoteBranch(branch, files) {
    run(ws, 'checkout', '-q', '-b', branch)
    for (const [file, content] of Object.entries(files)) write(file, content)
    run(ws, 'add', '.')
    commit(ws, `seed ${branch}`)
    run(ws, 'push', '-q', 'origin', branch)
    run(ws, 'checkout', '-q', 'main')
    run(ws, 'branch', '-q', '-D', branch)
    run(ws, 'update-ref', '-d', `refs/remotes/origin/${branch}`)
  }

  it('updates the file and the cards on that branch only', () => {
    seedRemoteBranch('stats', { 'README.md': STATS_README })

    const restore = switchToBranch('stats')
    expect(head()).toBe('stats')
    updateStatsOnFile('README.md', 'new stats')
    write('images/TScard-light.png', 'light')
    write('images/TScard-dark.png', 'dark')
    pushUpdatedFile('README.md', [
      'images/TScard-light.png',
      'images/TScard-dark.png'
    ])
    restore()

    // The workspace is back on main, as checked out.
    expect(head()).toBe('main')
    expect(fs.readFileSync(path.join(ws, 'README.md'), 'utf8')).toBe(TAGGED)
    expect(fs.existsSync(path.join(ws, 'images'))).toBe(false)
    expect(run(ws, 'status', '--porcelain')).toBe('')
    expect(run(remote, 'log', '--format=%an|%s', '-1', 'stats')).toBe(
      'Trailhead-Stats|Update Trailhead Stats in README.md'
    )
    expect(run(remote, 'show', 'stats:README.md')).toBe(
      'Stats branch\n<!--TH_Stats:start-->\nnew stats\n<!--TH_Stats:end-->'
    )
    expect(remoteBranchFiles('stats').sort()).toEqual([
      'README.md',
      'images/TScard-dark.png',
      'images/TScard-light.png'
    ])
    // main is untouched.
    expect(remoteLog()).toBe('t|init')
    expect(remoteBranchFiles('main')).toEqual(['README.md'])
  })

  it('fails before any change when the branch does not exist', () => {
    write('junk.txt', 'untracked')

    expect(() => switchToBranch('nope')).toThrow(
      'Error switching to branch nope: branch nope does not exist on origin. Create it first: this action never creates a branch'
    )
    expect(head()).toBe('main')
    expect(run(ws, 'status', '--porcelain')).toBe('?? junk.txt')
    expect(run(remote, 'for-each-ref', '--format=%(refname)')).toBe(
      'refs/heads/main'
    )
  })

  it('reports an unreachable origin as a git error', () => {
    fs.rmSync(remote, { recursive: true, force: true })

    expect(() => switchToBranch('stats')).toThrow(
      /^Error switching to branch stats: git ls-remote failed: /
    )
    expect(head()).toBe('main')
  })

  it('reads the branch with the token input, through the environment', () => {
    seedRemoteBranch('stats', { 'README.md': STATS_README })
    const token = 'ghs_secret123'
    const basic = Buffer.from(`x-access-token:${token}`).toString('base64')
    run(ws, 'remote', 'set-url', 'origin', 'https://github.com/o/r.git')
    // Keep the HTTPS URL, and deliver the real calls to the bare remote.
    const spy = vi
      .spyOn(childProcess, 'execFileSync')
      .mockImplementation((cmd, args, options) =>
        realExecFileSync(
          cmd,
          args.includes('ls-remote') || args.includes('fetch')
            ? args.map(arg => (arg === 'origin' ? remote : arg))
            : args,
          options
        )
      )

    switchToBranch('stats', token)

    const network = spy.mock.calls.filter(
      ([, args]) => args.includes('ls-remote') || args.includes('fetch')
    )
    spy.mockRestore()
    expect(network).toHaveLength(2)
    for (const [, args, options] of network) {
      expect(args.join(' ')).not.toContain(basic)
      expect(options.env).toMatchObject({
        GIT_CONFIG_KEY_1: 'http.https://github.com/.extraheader',
        GIT_CONFIG_VALUE_1: `AUTHORIZATION: basic ${basic}`
      })
    }
    expect(head()).toBe('stats')
  })

  describe('when the fetch URL differs from the push URL', () => {
    const token = 'ghs_secret123'
    const networkCalls = spy =>
      spy.mock.calls.filter(
        ([, args]) => args.includes('ls-remote') || args.includes('fetch')
      )

    beforeEach(() => {
      seedRemoteBranch('stats', { 'README.md': STATS_README })
      run(
        ws,
        'remote',
        'set-url',
        '--push',
        'origin',
        'https://github.com/o/r.git'
      )
    })

    it.each([
      [
        'http://github.com/o/r.git',
        'the token input only works with an HTTPS remote, but origin uses plain HTTP'
      ],
      [
        'https://elsewhere.example.com/o/r.git',
        'the token input only applies to https://github.com, but origin is on another host'
      ]
    ])('refuses the token for a fetch URL %s', (url, message) => {
      run(ws, 'remote', 'set-url', 'origin', url)
      const spy = vi.spyOn(childProcess, 'execFileSync')

      expect(() => switchToBranch('stats', token)).toThrow(
        `Error switching to branch stats: ${message}`
      )
      expect(networkCalls(spy)).toEqual([])
      spy.mockRestore()
      expect(head()).toBe('main')
    })

    it('refuses the token when TLS is off for the fetch URL only', () => {
      // Same host, but sslVerify is off for the fetch URL's path only.
      run(ws, 'remote', 'set-url', 'origin', 'https://github.com/o/fetch.git')
      run(
        ws,
        'config',
        'http.https://github.com/o/fetch.git.sslVerify',
        'false'
      )
      const spy = vi.spyOn(childProcess, 'execFileSync')

      expect(() => switchToBranch('stats', token)).toThrow(
        'Error switching to branch stats: refusing to send the token with TLS verification disabled (http.sslVerify)'
      )
      expect(networkCalls(spy)).toEqual([])
      spy.mockRestore()
    })

    it('leaves an env token unused when the fetch URL does not qualify', () => {
      // The fetch URL is the local bare remote: no header may go there.
      run(ws, 'remote', 'set-url', 'origin', remote)
      run(
        ws,
        'remote',
        'set-url',
        '--push',
        'origin',
        'https://github.com/o/r.git'
      )
      process.env.GITHUB_TOKEN = token
      const spy = vi.spyOn(childProcess, 'execFileSync')

      switchToBranch('stats')()

      const calls = networkCalls(spy)
      spy.mockRestore()
      expect(calls).toHaveLength(2)
      for (const [, , options] of calls) {
        expect(JSON.stringify(options.env)).not.toContain('extraheader')
      }
      expect(core.setSecret).not.toHaveBeenCalled()
    })
  })

  it('does not take a branch whose name only ends like the input', () => {
    seedRemoteBranch('feature/stats', { 'README.md': STATS_README })

    expect(() => switchToBranch('stats')).toThrow(
      'branch stats does not exist on origin'
    )
    expect(head()).toBe('main')
  })

  it.each(['--force', '-b', 'a b', 'a..b', '@{-1}', 'HEAD', '@', ''])(
    'rejects the invalid name %j before running git on it',
    branch => {
      const spy = vi.spyOn(childProcess, 'execFileSync')

      expect(() => switchToBranch(branch)).toThrow(
        /^Error switching to branch .*: branch must be a valid git branch name/
      )
      expect(spy).not.toHaveBeenCalled()
      spy.mockRestore()
      expect(head()).toBe('main')
    }
  )

  it.each(['pull_request', 'pull_request_target', 'pull_request_review'])(
    'refuses a %s workflow before running git or using a token',
    event => {
      seedRemoteBranch('stats', { 'README.md': STATS_README })
      run(ws, 'checkout', '-q', '--detach')
      process.env.GITHUB_EVENT_NAME = event
      const spy = vi.spyOn(childProcess, 'execFileSync')

      expect(() => switchToBranch('stats', 'ghs_secret123')).toThrow(
        `Error switching to branch stats: the branch input cannot be used in a ${event} workflow. Run it on schedule, push or workflow_dispatch`
      )
      expect(spy).not.toHaveBeenCalled()
      spy.mockRestore()
      expect(core.setSecret).not.toHaveBeenCalled()
    }
  )

  it.each(['push', 'schedule', 'workflow_dispatch'])(
    'accepts a %s workflow',
    event => {
      seedRemoteBranch('stats', { 'README.md': STATS_README })
      process.env.GITHUB_EVENT_NAME = event

      switchToBranch('stats')()

      expect(head()).toBe('main')
    }
  )

  it('never force-pushes over a branch that moved meanwhile, and restores', () => {
    seedRemoteBranch('stats', { 'README.md': STATS_README })
    const restore = switchToBranch('stats')
    // Someone else pushes to the branch after the fetch.
    const other = path.join(tmp, 'other')
    run(tmp, 'clone', '-q', '-b', 'stats', remote, other)
    fs.writeFileSync(path.join(other, 'other.txt'), 'other')
    run(other, 'add', '.')
    commit(other, 'other')
    run(other, 'push', '-q', 'origin', 'stats')

    updateStatsOnFile('README.md', 'new stats')
    expect(() => pushUpdatedFile('README.md', [])).toThrow(
      /^Error pushing changes: git push failed: /
    )
    expect(run(remote, 'log', '--format=%s', '-1', 'stats')).toBe('other')

    // A failed run still goes back to main, without the uncommitted update.
    restore()
    expect(head()).toBe('main')
    expect(fs.readFileSync(path.join(ws, 'README.md'), 'utf8')).toBe(TAGGED)
    expect(run(ws, 'status', '--porcelain')).toBe('')
  })

  it.each([
    ['modified', () => write('README.md', 'local edit')],
    [
      'staged',
      () => {
        write('README.md', 'local edit')
        run(ws, 'add', 'README.md')
      }
    ]
  ])(
    'refuses %s tracked files before any network call, and keeps them',
    (_kind, change) => {
      seedRemoteBranch('stats', { 'README.md': STATS_README })
      change()
      fs.rmSync(remote, { recursive: true, force: true })

      expect(() => switchToBranch('stats')).toThrow(
        'Error switching to branch stats: the workspace has uncommitted changes to tracked files'
      )
      expect(head()).toBe('main')
      expect(fs.readFileSync(path.join(ws, 'README.md'), 'utf8')).toBe(
        'local edit'
      )
    }
  )

  it('keeps untracked files across the switch and the restore', () => {
    seedRemoteBranch('stats', { 'README.md': STATS_README })
    write('notes.txt', 'mine')

    switchToBranch('stats')()

    expect(head()).toBe('main')
    expect(fs.readFileSync(path.join(ws, 'notes.txt'), 'utf8')).toBe('mine')
  })

  it('refuses to overwrite ignored files that the branch tracks', () => {
    seedRemoteBranch('stats', {
      'README.md': STATS_README,
      '_site/index.html': 'branch copy'
    })
    // An earlier step's build output, ignored on the checked out branch.
    fs.appendFileSync(path.join(ws, '.git', 'info', 'exclude'), '_site/\n')
    write('_site/index.html', 'build output')

    expect(() => switchToBranch('stats')).toThrow(
      'Error switching to branch stats'
    )
    expect(head()).toBe('main')
    expect(fs.readFileSync(path.join(ws, '_site', 'index.html'), 'utf8')).toBe(
      'build output'
    )
  })

  it('fails loudly when the checkout cannot be restored', () => {
    seedRemoteBranch('stats', { 'README.md': STATS_README })
    const restore = switchToBranch('stats')
    run(ws, 'branch', '-q', '-D', 'main')

    expect(() => restore()).toThrow(
      /^Error restoring the checkout after branch stats: git checkout failed: .*The workspace is still on stats: do not run later steps on it$/s
    )
  })

  it('keeps the checked out branch and its commits when it is the target', () => {
    write('README.md', 'local commit')
    run(ws, 'add', '.')
    commit(ws, 'local')
    const local = run(ws, 'rev-parse', 'HEAD')

    // Uncommitted changes are fine: nothing is switched or restored.
    write('README.md', 'uncommitted')

    const restore = switchToBranch('main')
    restore()

    expect(head()).toBe('main')
    expect(run(ws, 'rev-parse', 'HEAD')).toBe(local)
    expect(fs.readFileSync(path.join(ws, 'README.md'), 'utf8')).toBe(
      'uncommitted'
    )
  })

  it('restores a detached HEAD to the same commit', () => {
    seedRemoteBranch('stats', { 'README.md': STATS_README })
    run(ws, 'checkout', '-q', '--detach')
    const original = run(ws, 'rev-parse', 'HEAD')

    const restore = switchToBranch('stats')
    expect(head()).toBe('stats')
    updateStatsOnFile('README.md', 'new stats')
    pushUpdatedFile('README.md', [])
    restore()

    expect(run(remote, 'show', 'stats:README.md')).toContain('new stats')
    expect(() => run(ws, 'symbolic-ref', '-q', 'HEAD')).toThrow()
    expect(run(ws, 'rev-parse', 'HEAD')).toBe(original)
  })

  it('refuses a local branch with commits that are not on origin', () => {
    seedRemoteBranch('stats', { 'README.md': STATS_README })
    // An earlier step committed on a local stats branch, never pushed.
    run(ws, 'checkout', '-q', '-b', 'stats')
    write('local.txt', 'local work')
    run(ws, 'add', '.')
    commit(ws, 'local work')
    const local = run(ws, 'rev-parse', 'HEAD')
    run(ws, 'checkout', '-q', 'main')

    expect(() => switchToBranch('stats')).toThrow(
      'Error switching to branch stats: the local branch stats has commits that are not on origin. Push or delete it before this step'
    )
    expect(head()).toBe('main')
    expect(run(ws, 'rev-parse', 'refs/heads/stats')).toBe(local)
  })

  it.each([
    ['rev-parse', args => args.some(arg => arg.endsWith('^{commit}'))],
    ['merge-base', args => args.includes('merge-base')]
  ])(
    'reports a real git error from %s instead of guessing',
    (label, matches) => {
      seedRemoteBranch('stats', { 'README.md': STATS_README })
      run(ws, 'branch', 'stats', 'main')
      const spy = vi
        .spyOn(childProcess, 'execFileSync')
        .mockImplementation((cmd, args, options) => {
          if (matches(args)) {
            throw Object.assign(new Error('boom'), {
              status: 128,
              stderr: 'fatal: broken'
            })
          }
          return realExecFileSync(cmd, args, options)
        })

      expect(() => switchToBranch('stats')).toThrow(
        `Error switching to branch stats: git ${label} failed: fatal: broken`
      )
      spy.mockRestore()
      expect(head()).toBe('main')
    }
  )

  it('moves a local branch that is behind origin forward', () => {
    seedRemoteBranch('stats', { 'README.md': STATS_README })
    run(ws, 'fetch', '-q', 'origin', 'stats')
    run(ws, 'branch', 'stats', 'FETCH_HEAD~1')

    switchToBranch('stats')

    expect(run(ws, 'rev-parse', 'HEAD')).toBe(run(remote, 'rev-parse', 'stats'))
  })

  it('resets a stale local branch to the one on origin', () => {
    seedRemoteBranch('stats', { 'README.md': STATS_README })
    run(ws, 'branch', 'stats', 'main')

    switchToBranch('stats')

    expect(run(ws, 'rev-parse', 'HEAD')).toBe(run(remote, 'rev-parse', 'stats'))
  })

  it('keeps a shallow checkout shallow', () => {
    seedRemoteBranch('stats', { 'README.md': STATS_README })
    // Two commits on the branch, so a full fetch would bring both.
    const seeder = path.join(tmp, 'seeder')
    run(tmp, 'clone', '-q', '-b', 'stats', remote, seeder)
    fs.writeFileSync(path.join(seeder, 'more.txt'), 'more')
    run(seeder, 'add', '.')
    commit(seeder, 'more')
    run(seeder, 'push', '-q', 'origin', 'stats')
    const shallow = path.join(tmp, 'shallow')
    run(
      tmp,
      'clone',
      '-q',
      '--depth=1',
      '-b',
      'main',
      `file://${remote}`,
      shallow
    )
    process.env.GITHUB_WORKSPACE = shallow

    switchToBranch('stats')

    expect(run(shallow, 'symbolic-ref', '--short', 'HEAD')).toBe('stats')
    expect(run(shallow, 'rev-parse', '--is-shallow-repository')).toBe('true')
    expect(run(shallow, 'rev-list', '--count', 'HEAD')).toBe('1')
  })
})

describe('pushUpdatedFile when the branch moved during the run', () => {
  const identity = ['-c', 'user.name=t', '-c', 'user.email=t@t']
  const CARD = 'images/TScard-light.png'
  let other

  const commitAll = (cwd, message) => {
    run(cwd, 'add', '-A')
    run(cwd, ...identity, 'commit', '-qm', message)
  }
  // Someone else pushes while the action runs.
  function pushOther(files, branch = 'main') {
    if (!fs.existsSync(other)) {
      run(tmp, 'clone', '-q', remote, other)
    }
    run(other, 'fetch', '-q', 'origin')
    run(other, 'checkout', '-q', '-B', branch, `origin/${branch}`)
    for (const [file, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(other, file)), { recursive: true })
      fs.writeFileSync(path.join(other, file), content)
    }
    commitAll(other, 'other')
    run(other, 'push', '-q', 'origin', branch)
    return run(remote, 'rev-parse', branch)
  }
  const show = (file, branch = 'main') =>
    run(remote, 'show', `${branch}:${file}`)
  const read = file => fs.readFileSync(path.join(ws, file), 'utf8')
  const apply = () => updateStatsOnFile('README.md', 'new stats')
  // What main.js does once the stats are drawn.
  function push(cards = [], applyUpdate = apply) {
    apply()
    for (const card of cards) write(card, 'mine')
    pushUpdatedFile('README.md', cards, '', 'stats', applyUpdate)
  }
  const pushes = spy =>
    spy.mock.calls.filter(([, args]) => args.includes('push')).length
  // A remote that refuses every push.
  function refusingRemote() {
    const hook = path.join(remote, 'hooks', 'pre-receive')
    fs.writeFileSync(hook, '#!/bin/sh\necho "protected branch" >&2\nexit 1\n', {
      mode: 0o755
    })
  }
  // As actions/checkout does for a commit that is no longer the tip.
  function shallowCheckout(sha) {
    run(remote, 'config', 'uploadpack.allowAnySHA1InWant', 'true')
    fs.rmSync(ws, { recursive: true })
    run(tmp, 'init', '-q', '-b', 'main', ws)
    run(ws, 'remote', 'add', 'origin', `file://${remote}`)
    run(
      ws,
      'fetch',
      '-q',
      '--depth=1',
      'origin',
      `+${sha}:refs/remotes/origin/main`
    )
    run(ws, 'checkout', '-q', '-B', 'main', 'refs/remotes/origin/main')
  }

  beforeEach(() => {
    other = path.join(tmp, 'other')
  })

  it('makes the commit again on the new tip, keeping both changes', () => {
    pushOther({ 'README.md': TAGGED.replace('Outro', 'Their outro') })
    push()

    expect(show('README.md')).toBe(
      'Intro\n<!--TH_Stats:start-->\nnew stats\n<!--TH_Stats:end-->\nTheir outro'
    )
    expect(remoteLog()).toBe('Trailhead-Stats|stats\nt|other\nt|init')
    expect(run(ws, 'status', '--porcelain')).toBe('')
    expect(core.info).toHaveBeenCalledTimes(2)
    expect(core.info).toHaveBeenCalledWith(
      'The branch refs/heads/main moved during the run, trying again on its new tip, where the local branch stays.'
    )
  })

  it.each([
    ['changed', true],
    ['added', false]
  ])('pushes its cards when the other commit %s them', (_label, existing) => {
    if (existing) {
      write(CARD, 'old')
      commitAll(ws, 'cards')
      run(ws, 'push', '-q', 'origin', 'main')
    }
    pushOther({ [CARD]: 'theirs', 'other.txt': 'other' })
    push([CARD])

    expect(show(CARD)).toBe('mine')
    expect(show('other.txt')).toBe('other')
    expect(remoteLog().split('\n')[0]).toBe('Trailhead-Stats|stats')
    expect(run(ws, 'status', '--porcelain')).toBe('')
  })

  it('writes a new card again', () => {
    pushOther({ 'other.txt': 'other' })
    push([CARD])

    expect(show(CARD)).toBe('mine')
  })

  it('is a success when the new tip already has the same content', () => {
    const theirs = pushOther({
      'README.md': TAGGED.replace('old', 'new stats')
    })

    expect(() => push()).not.toThrow()
    expect(run(remote, 'rev-parse', 'main')).toBe(theirs)
    expect(run(ws, 'rev-parse', 'HEAD')).toBe(theirs)
  })

  it('fails when the new tip has no tags left', () => {
    const theirs = pushOther({ 'README.md': 'No tags' })

    expect(() => push()).toThrow(
      'Error pushing changes: Error updating README.md: Start or end tag not found in README.md'
    )
    expect(run(remote, 'rev-parse', 'main')).toBe(theirs)
  })

  it('starts again from a shallow checkout of an old commit', () => {
    const old = run(ws, 'rev-parse', 'HEAD')
    pushOther({ 'other.txt': 'other' })
    shallowCheckout(old)
    push([CARD])

    expect(show('other.txt')).toBe('other')
    expect(show(CARD)).toBe('mine')
    expect(remoteLog().split('\n')[0]).toBe('Trailhead-Stats|stats')
    expect(run(ws, 'rev-parse', '--is-shallow-repository')).toBe('true')
  })

  it('does so with the branch input set to the checked out branch', () => {
    const old = run(ws, 'rev-parse', 'HEAD')
    pushOther({ 'other.txt': 'other' })
    shallowCheckout(old)
    const restore = switchToBranch('main')
    push()
    restore()

    expect(show('README.md')).toContain('new stats')
    expect(show('other.txt')).toBe('other')
  })

  it('restores the checkout after a retry on the branch input', () => {
    run(ws, 'push', '-q', 'origin', 'main:stats')
    const restore = switchToBranch('stats')
    pushOther({ 'other.txt': 'other' }, 'stats')
    push([CARD])
    restore()

    expect(show('other.txt', 'stats')).toBe('other')
    expect(show(CARD, 'stats')).toBe('mine')
    expect(remoteLog()).toBe('t|init')
    expect(run(ws, 'symbolic-ref', 'HEAD')).toBe('refs/heads/main')
    expect(run(ws, 'status', '--porcelain')).toBe('')
  })

  it('keeps unrelated modified and staged files', () => {
    write('modified.txt', 'committed')
    commitAll(ws, 'file')
    run(ws, 'push', '-q', 'origin', 'main')
    pushOther({ 'other.txt': 'other' })
    write('modified.txt', 'local edit')
    write('staged.txt', 'staged')
    run(ws, 'add', 'staged.txt')
    push()

    expect(show('other.txt')).toBe('other')
    expect(show('modified.txt')).toBe('committed')
    expect(read('modified.txt')).toBe('local edit')
    // `run` trims the leading space of the first line.
    expect(run(ws, 'status', '--porcelain')).toBe(
      'M modified.txt\nA  staged.txt'
    )
  })

  it('fails with both reasons rather than overwrite a local change', () => {
    write('notes.txt', 'committed')
    commitAll(ws, 'notes')
    run(ws, 'push', '-q', 'origin', 'main')
    const theirs = pushOther({ 'notes.txt': 'theirs' })
    write('notes.txt', 'local edit')

    expect(() => push()).toThrow(
      /^Error pushing changes: git push failed: .*could not be made again on it: git checkout failed: .*notes\.txt/s
    )
    expect(read('notes.txt')).toBe('local edit')
    expect(run(ws, 'log', '-1', '--format=%s')).toBe('stats')
    expect(run(remote, 'rev-parse', 'main')).toBe(theirs)
  })

  it('pushes once when the remote refuses for another reason', () => {
    refusingRemote()
    const spy = vi.spyOn(childProcess, 'execFileSync')

    expect(() => push()).toThrow(
      /^Error pushing changes: git push failed: .*protected branch/s
    )
    expect(pushes(spy)).toBe(1)
    spy.mockRestore()
    expect(core.info).not.toHaveBeenCalled()
    expect(run(ws, 'log', '-1', '--format=%s')).toBe('stats')
  })

  it('reports the push error when the branch cannot be read again', () => {
    refusingRemote()
    run(ws, 'remote', 'set-url', '--push', 'origin', remote)
    run(ws, 'remote', 'set-url', 'origin', path.join(tmp, 'nowhere.git'))

    expect(() => push()).toThrow(
      /^Error pushing changes: git push failed: .*protected branch/s
    )
  })

  it('stops after 3 pushes when the branch keeps moving', () => {
    let moves = 0
    const spy = vi
      .spyOn(childProcess, 'execFileSync')
      .mockImplementation((command, args, options) => {
        if (args.includes('push') && options.cwd === ws) {
          moves += 1
          spy.mockImplementation(realExecFileSync)
          pushOther({ 'other.txt': `${moves}` })
          spy.mockImplementation(moving)
        }
        return realExecFileSync(command, args, options)
      })
    const moving = spy.getMockImplementation()

    expect(() => push()).toThrow(/^Error pushing changes: git push failed: /)
    spy.mockRestore()
    expect(moves).toBe(3)
    expect(core.info).toHaveBeenCalledTimes(2)
    expect(show('other.txt')).toBe('3')
  })

  it('never drops an earlier commit that was not pushed', () => {
    write('earlier.txt', 'earlier step')
    commitAll(ws, 'earlier')
    pushOther({ 'other.txt': 'other' })

    expect(() => push()).toThrow(/^Error pushing changes: git push failed: /)
    expect(run(ws, 'log', '--format=%s')).toBe('stats\nearlier\ninit')
    expect(core.info).not.toHaveBeenCalled()
  })

  it('never drops the uncommitted changes of the display file', () => {
    pushOther({ 'other.txt': 'other' })
    // An earlier step, outside the tags: our commit holds it too.
    write('README.md', TAGGED.replace('Intro', 'Edited intro'))

    expect(() => push()).toThrow(/^Error pushing changes: git push failed: /)
    expect(read('README.md')).toContain('Edited intro')
    expect(run(ws, 'log', '--format=%s')).toBe('stats\ninit')
  })

  it('reads the new tip with the token input, without its hooks', () => {
    pushOther({ 'other.txt': 'other' })
    const token = 'ghs_secret123'
    const basic = Buffer.from(`x-access-token:${token}`).toString('base64')
    run(ws, 'remote', 'set-url', 'origin', 'https://github.com/o/r.git')
    const marker = path.join(tmp, 'hook-ran')
    fs.writeFileSync(
      path.join(ws, '.git', 'hooks', 'post-checkout'),
      `#!/bin/sh\ntouch '${marker}'\n`,
      { mode: 0o755 }
    )
    // Keep the HTTPS URL, and deliver the real calls to the bare remote.
    const spy = vi
      .spyOn(childProcess, 'execFileSync')
      .mockImplementation((command, args, options) =>
        realExecFileSync(
          command,
          args.some(arg => ['push', 'fetch', 'ls-remote'].includes(arg))
            ? args.map(arg => (arg === 'origin' ? remote : arg))
            : args,
          options
        )
      )
    apply()
    pushUpdatedFile('README.md', [], token, 'stats', apply)

    const network = spy.mock.calls.filter(([, args]) =>
      args.some(arg => ['push', 'fetch', 'ls-remote'].includes(arg))
    )
    spy.mockRestore()
    expect(network).toHaveLength(4)
    for (const [, args, options] of network) {
      // ls-remote runs no hook.
      if (!args.includes('ls-remote')) {
        expect(args).toContain('core.hooksPath=/dev/null')
      }
      expect(args.join(' ')).not.toContain(basic)
      expect(options.env.GIT_CONFIG_VALUE_1).toBe(
        `AUTHORIZATION: basic ${basic}`
      )
    }
    expect(fs.existsSync(marker)).toBe(false)
    expect(show('other.txt')).toBe('other')
  })

  it.each([
    ['changed', true],
    ['added', false]
  ])(
    'replaces a link the other commit %s at a card path, not its target',
    (_label, existing) => {
      if (existing) {
        write(CARD, 'old')
        commitAll(ws, 'cards')
        run(ws, 'push', '-q', 'origin', 'main')
      }
      run(tmp, 'clone', '-q', remote, other)
      fs.writeFileSync(path.join(other, 'notes.txt'), 'theirs')
      fs.mkdirSync(path.join(other, 'images'), { recursive: true })
      fs.rmSync(path.join(other, CARD), { force: true })
      fs.symlinkSync('../notes.txt', path.join(other, CARD))
      commitAll(other, 'link')
      run(other, 'push', '-q', 'origin', 'main')
      push([CARD])

      expect(show('notes.txt')).toBe('theirs')
      expect(read('notes.txt')).toBe('theirs')
      expect(show(CARD)).toBe('mine')
      expect(run(remote, 'ls-tree', 'main', CARD)).toMatch(/^100644 /)
    }
  )

  it('never drops a commit that is only on another branch of origin', () => {
    pushOther({ 'first.txt': 'first' })
    run(other, 'checkout', '-q', '-b', 'feature')
    fs.writeFileSync(path.join(other, 'feature.txt'), 'feature')
    commitAll(other, 'feature')
    run(other, 'push', '-q', 'origin', 'feature')
    // An earlier step brought the feature branch into main, without pushing.
    run(ws, 'fetch', '-q', 'origin')
    run(ws, 'merge', '-q', '--ff-only', 'origin/feature')
    pushOther({ 'other.txt': 'other' })

    expect(() => push()).toThrow(/^Error pushing changes: git push failed: /)
    expect(run(ws, 'log', '--format=%s')).toBe('stats\nfeature\nother\ninit')
    expect(core.info).not.toHaveBeenCalled()
  })

  it('does not take its own commit for a move, with several push URLs', () => {
    const mirror = path.join(tmp, 'mirror.git')
    run(tmp, 'clone', '-q', '--bare', remote, mirror)
    fs.writeFileSync(
      path.join(mirror, 'hooks', 'pre-receive'),
      '#!/bin/sh\nexit 1\n',
      { mode: 0o755 }
    )
    run(ws, 'remote', 'set-url', '--add', '--push', 'origin', remote)
    run(ws, 'remote', 'set-url', '--add', '--push', 'origin', mirror)

    expect(() => push()).toThrow(/^Error pushing changes: git push failed: /)
    expect(remoteLog().split('\n')[0]).toBe('Trailhead-Stats|stats')
    expect(core.info).not.toHaveBeenCalled()
  })

  it('leaves the history of a clone alone when the branch did not move', () => {
    for (const name of ['a', 'b', 'c']) {
      write(`${name}.txt`, name)
      commitAll(ws, name)
    }
    run(ws, 'push', '-q', 'origin', 'main')
    fs.rmSync(ws, { recursive: true })
    run(tmp, 'clone', '-q', '--depth=3', `file://${remote}`, ws)
    refusingRemote()

    expect(() => push()).toThrow(/protected branch/)
    expect(run(ws, 'log', '--format=%s')).toBe('stats\nc\nb\na')
  })
})

describe('gitPath', () => {
  it('writes a path with slashes, whatever the platform separator', () => {
    expect(gitPath('docs\\stats\\README.md', '\\')).toBe('docs/stats/README.md')
    expect(gitPath(path.join('docs', 'README.md'))).toBe('docs/README.md')
  })
})

describe('what the run says', () => {
  const lines = () => core.info.mock.calls.map(([line]) => line)
  const warnings = () => core.warning.mock.calls.map(([line]) => line)
  const commitAll = cwd => {
    run(cwd, 'add', '.')
    run(cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'x')
  }

  it('names the file and the branch of the commit', () => {
    write('README.md', 'updated')

    pushUpdatedFile('README.md')

    expect(lines()).toEqual(['Pushed a commit to main: README.md.'])
  })

  it('says that the file is up to date', () => {
    pushUpdatedFile('README.md')

    expect(lines()).toEqual([
      'README.md is already up to date, nothing to commit.'
    ])
    expect(warnings()).toEqual([])
  })

  it('says it for the cards too', () => {
    write('images/card.png', 'card')
    commitAll(ws)

    pushUpdatedFile('README.md', ['images/card.png'])

    expect(lines()).toEqual([
      'README.md and the cards are already up to date, nothing to commit.'
    ])
  })

  it('warns when display-file is in another repository', () => {
    run(ws, 'init', '-q', '-b', 'main', 'site')
    write('site/README.md', TAGGED)
    commitAll(path.join(ws, 'site'))
    updateStatsOnFile('site/README.md', 'new stats')

    pushUpdatedFile('site/README.md')

    expect(warnings()).toEqual([
      'site/README.md was written but is not committed: it is inside another git repository, site, and only the one at the root of the workspace is committed.'
    ])
    expect(lines()).toEqual([])
    expect(remoteLog()).toBe('t|init')
  })

  it('warns when the cards are in another repository', () => {
    run(ws, 'init', '-q', '-b', 'main', 'site')
    write('site/card.png', 'card')
    commitAll(path.join(ws, 'site'))
    write('site/card.png', 'new card')

    pushUpdatedFile('README.md', ['site/card.png'])

    expect(warnings()).toEqual([
      expect.stringMatching(/^site\/card\.png was written but is not committed/)
    ])
    expect(lines()).toEqual([])
  })

  it('warns about a display-file in a submodule', () => {
    const library = path.join(tmp, 'library')
    run(tmp, 'init', '-q', '-b', 'main', library)
    fs.writeFileSync(path.join(library, 'README.md'), TAGGED)
    commitAll(library)
    run(
      ws,
      '-c',
      'protocol.file.allow=always',
      'submodule',
      'add',
      '-q',
      library,
      'mod'
    )
    commitAll(ws)
    updateStatsOnFile('mod/README.md', 'new stats')

    pushUpdatedFile('mod/README.md')

    expect(warnings()).toEqual([
      expect.stringContaining('inside another git repository, mod')
    ])
    expect(lines()).toEqual([])
  })

  // Only a disk that ignores case opens a file under another name.
  const ignoresCase = fs.existsSync(
    path.join(import.meta.dirname, 'UPDATEFILE.TEST.JS')
  )
  it.runIf(ignoresCase)('warns about a name with another case', () => {
    updateStatsOnFile('readme.md', 'new stats')

    pushUpdatedFile('readme.md')

    expect(warnings()).toEqual([
      'readme.md was written but is not committed: git tracks it as README.md: write display-file with the same case.'
    ])
    expect(lines()).toEqual([])
  })

  it('does not warn about a new file', () => {
    write('NEW.md', 'new')

    pushUpdatedFile('NEW.md')

    expect(warnings()).toEqual([])
    expect(lines()).toEqual(['Pushed a commit to main: NEW.md.'])
  })

  it('shows the two tags when they are missing', () => {
    write('README.md', 'No tags here')

    expect(() => updateStatsOnFile('README.md', 'x')).toThrow(
      'Add these two lines where the stats go:\n<!--TH_Stats:start-->\n<!--TH_Stats:end-->'
    )
  })

  it('says how to create a display file that does not exist', () => {
    expect(() => updateStatsOnFile('nowhere.md', 'x')).toThrow(
      /Error updating nowhere\.md: ENOENT.*Create the file with these two lines, or check display-file and the checked out branch:\n<!--TH_Stats:start-->/s
    )
  })

  const failGit = error =>
    vi.spyOn(childProcess, 'execFileSync').mockImplementation(() => {
      throw Object.assign(new Error('failed'), error)
    })
  const messageOf = () => {
    try {
      git('push', ['push'])
    } catch (error) {
      return error.message
    } finally {
      vi.restoreAllMocks()
    }
  }

  it.each([
    [
      "remote: Permission to o/r.git denied to github-actions[bot].\nfatal: unable to access 'https://github.com/o/r/': The requested URL returned error: 403",
      'Add `permissions: contents: write` to the job.'
    ],
    [
      "fatal: could not read Username for 'https://github.com': terminal prompts disabled",
      'git has no credentials for origin: give the `token` input'
    ]
  ])('keeps the message of git and adds what to do: %s', (stderr, hint) => {
    failGit({ status: 128, stderr })

    const message = messageOf()

    expect(message).toContain(`git push failed: ${stderr}\n${hint}`)
  })

  it('adds nothing to a refusal for someone else', () => {
    const stderr = 'remote: Permission to o/r.git denied to octocat.'
    failGit({ status: 128, stderr })

    expect(messageOf()).toBe(`git push failed: ${stderr}`)
  })

  it('says that git is not installed', () => {
    failGit({ code: 'ENOENT', status: null })

    expect(messageOf()).toBe(
      'git push failed: git was not found. Install it on the runner and add it to PATH'
    )
  })

  it('never lets git wait for an answer', () => {
    const spy = vi.spyOn(childProcess, 'execFileSync')

    pushUpdatedFile('README.md')

    for (const [, , options] of spy.mock.calls) {
      expect(options.env.GIT_TERMINAL_PROMPT).toBe('0')
    }
    spy.mockRestore()
  })
})

# Agent Context - Trailhead Stats

GitHub Action that fetches a public Trailhead profile and writes the stats (text
or a PNG or SVG card) between `<!--TH_Stats:start-->` and `<!--TH_Stats:end-->`
in a file of the user's repository. The configurator (`site/`), at
<https://nabondance.github.io/Trailhead-Stats/>, lets users choose the options
and gives them the workflow.

## Rules

1. **Use `pnpm`**, never `npm` or `yarn`.
2. **`dist/` is frozen.** It is what `@main` users run, and it only changes in
   release-please PRs, where CI builds and commits it. Never run `pnpm all`,
   `pnpm bundle` or `pnpm package`. A hook blocks them and CI (`dist-guard.yml`)
   fails any other PR touching `dist/`.
3. **Check with `bash scripts/agent/verify.sh`, not `pnpm test`.** It also runs
   the format, lint, input contract, build, configurator and `dist/` checks.
4. **Never call `run()` locally.** Unless `display-type` is `output` or `commit`
   is `false`, it commits and pushes. Use `bash scripts/agent/smoke.sh`, which
   cannot write.
5. **New work ships as v3 minor releases.** v3.0.0 is out, so nothing may break
   v3 users: a new input is opt-in and its default keeps the current output (the
   only exceptions, decided by the owner: since v3.4, `card-style` is `modern`,
   `card-resolution` is `high` and `card-link` is `profile`; since v3.5, the
   `modern` card has a new design; since v3.9, the card draws up to 11 badges of
   each kind and 7 stamps, and shows the certifications due for maintenance as
   active). Ask the owner before any breaking change. v2 is frozen, so never
   propose a v2.x release.
6. **Track work in the private GitHub Project #1** (owner `nabondance`). Never
   create repo issues, labels or milestones. The `Version` field is the roadmap:
   the lowest version with open items is next. `v3.x` items are not planned yet.
7. **Commits** follow `type(scope): description`. Common scopes: `core`, `deps`,
   `ui`, `config`, `release`, `util`, `auth`. PRs are squash merged and the PR
   title becomes the commit, so it follows the same format, with a `!` for a
   breaking change.

## Releases

`release.yml` keeps a release PR open with the next version, `CHANGELOG.md` and
a fresh `dist/`, all from the commit types on `main`: `feat` gives a minor
version, `fix` a patch, `!` a major. It takes everything merged so far, so do
not merge an item planned for a later version early. **Merging that PR creates
the version tag and a draft release.** Publishing the draft, with the
Marketplace box ticked, releases it for good, moves the major tag (`v3`,
`major-tag.yml`) and publishes the configurator (`pages.yml`). That site is
built from the latest release, never from `main`, so a change to `site/` or
`src/card/` shows there only after the next release. Leave both steps to the
owner. Never edit `CHANGELOG.md`, the version or a tag by hand. Dependabot
auto-merges start no workflow, so `ci.yml` and `release.yml` also run daily. To
release at once after one, run `gh workflow run release.yml` and let the checks
pass before merging the release PR. After merging it, wait for the `Release` run
to pass before publishing: it fails if `dist/` of the tag does not match its
source.

### Bad release

For the owner only: agents never move a tag or touch a release. A published
release is immutable: its tag and files cannot change, so it is replaced by a
new one. Here `v3.5.0` stands for the last good release.

1. Move `v3` back to it:

   ```bash
   sha="$(gh api repos/nabondance/Trailhead-Stats/commits/v3.5.0 --jq .sha)"
   gh api -X PATCH repos/nabondance/Trailhead-Stats/git/refs/tags/v3 \
     -f sha="$sha" -F force=true
   ```

2. Mark it as the latest release: `gh release edit v3.5.0 --latest`. Do this
   before anyone runs `Major tag` by hand: that run follows the latest release,
   so it would move `v3` forward to the bad one again. It never moves `v3` back,
   so it cannot replace step 1.
3. Publish the configurator of that release: `gh workflow run pages.yml`, after
   step 2 as it also follows the latest release.
4. Merge a `fix:` or `revert:` PR. GitHub titles a revert `Revert "..."`, which
   makes no release: rename it. Then merge the release PR and publish the draft,
   which moves `v3` forward. It releases everything on `main`, so check what
   else was merged since the bad one.

Users of `@main` run `dist/` of `main`, so they only get the fix when that
release PR is merged. Users pinned to the bad version have to change it.

## Code Map

| File                   | Purpose                                                   |
| ---------------------- | --------------------------------------------------------- |
| `action.yml`           | Public contract: inputs, outputs, runtime                 |
| `src/main.js`          | Orchestrates fetch, display, file update, push            |
| `src/actionInputs.js`  | Reads and validates inputs (`validators.js`)              |
| `src/getStats.js`      | Trailhead GraphQL calls (`queries.js`)                    |
| `src/mvpStatus.js`     | Salesforce MVP status, optional (`optionalFetch.js`)      |
| `src/sfdxHardis.js`    | sfdx-hardis training badge, optional (`optionalFetch.js`) |
| `src/prepareData.js`   | Normalizes the data, also used by the configurator        |
| `src/displayStats.js`  | Renders text and card                                     |
| `src/statsOutput.js`   | Shape of the public JSON `stats` output                   |
| `src/rankStatus.js`    | Agentblazer level and progress to the next rank           |
| `src/cardCss.js`       | Styles of the card                                        |
| `src/card/`            | Card HTML, one module per section (`html.js`)             |
| `src/cardGenerator.js` | Card PNG or SVG through Puppeteer                         |
| `src/browserPath.js`   | Finds the Chrome or Chromium of the runner                |
| `src/cardSvg.js`       | SVG file of a card, with its icons embedded               |
| `src/updateFile.js`    | Replaces the tagged block, commits and pushes             |
| `src/cardBranch.js`    | Publishes the cards on `card-branch`, one commit          |
| `site/`                | Configurator page, runs `src/card/` in the browser        |
| `scripts/site/`        | Builds the page from `action.yml` and example profiles    |
| `scripts/ci/`          | PR card previews (`scenarios.js`), configurator check     |

User docs: `README.md` (start, inputs, outputs), `docs/card.md` (each card
option, with pictures), `docs/ai-setup.md` (for the assistants of the users),
`docs/migration-v3.md`, `QUICKSTART.md`, `card-examples.md` and `llms.txt`.

## Known Pitfalls

- The Trailhead API can return HTTP 200 with `trailheadStats: null` or with
  GraphQL `errors`. `src/getStats.js` validates every response, retries, then
  throws, so nothing is rendered or committed. Keep new fetches and fields on
  that path: never fall back to partial data. There are three exceptions, all
  optional. An error on the Agentblazer levels alone shows no level. The other
  two come from another service, so `src/optionalFetch.js` makes one short
  attempt, unless the input is off, and a failure shows nothing: the sfdx-hardis
  badge, and the MVP status of the Trailblazer Community, read-only since
  2026-10-30. `show-mvp` is on by default, as the owner decided, so its failures
  are a line in the log, not a warning for every user.
- `src/card/` and what it imports must also run in a browser: no Node module and
  no package. `card-browser-safe.test.js` checks it.
- Safari misplaces an element with a position, filter, opacity, clip-path or
  transform in a scaled SVG card, as on a phone. `src/cardSvg.js` takes them out
  of the card, and the card previews fail if one is left.
- `@main` runs `action.yml` of `main` with the last released `dist/`, so a new
  default has to be a value that this `dist/` accepts.
- Changing `action.yml` inputs means updating `actionInputs.js`, the README
  tables and `docs/ai-setup.md` too. `action-contract` checks them. For a card
  input, also explain it in `docs/card.md`, which nothing checks. The
  configurator takes a new input by itself, with its text of `action.yml`, but
  puts it in a part of the card by the words of its name, and hides it when the
  option that leads this part is `hidden`: `site.test.js` fails until the input
  is offered or listed there as an exception. Friendlier words go in
  `site/wording.js`, and so does what replaces typing (`items`, `menu` or
  `quick`). Each value of a card input also has to show in a CI preview: add it
  to a scenario of `scripts/ci/scenarios.js` that has room for it, not to a new
  one.
- "Show my card" of the configurator reads the profile through
  `/api/stats/profile` of Trailhead Banner (`site/profile.js`), as Trailhead
  answers no other website. A new data field of the card has to be added there
  too, and deployed first.
- `__tests__/__snapshots__/golden.test.js.snap` is the v2 output baseline.
  Update it only for an intended output change, and say so in the PR.

## Skills

- **`verify`**: format, lint, tests, contract, temp build, configurator in a
  browser, `dist/` untouched
- **`smoke [username]`**: live read-only run, fails on `undefined` or `null`
- **`golden [--update]`**: compare rendered output with the v2 baseline
- **`card-preview [--out dir]`**: render text and cards from fixtures
- **`action-contract`**: check `action.yml`, `actionInputs.js`, README and
  `docs/ai-setup.md` agree
- **`trailhead-api`**: endpoints, queries, and how to debug API responses
- **`v3-next`**: take the next roadmap item through to a draft PR
- **`cold-review [pr]`**: zero-context review by the `code-goldfish` agent
- **`full-review [pr]`**: cold, full-context and security reviews, merged

### Design work (EGM plugin)

The [Elephant-Goldfish Model](https://github.com/google/elephant-goldfish-model)
plugin (`egm@egm`) is enabled in `.claude/settings.json`. If its skills are
missing, install it once:

- Claude Code:
  `claude plugin marketplace add google/elephant-goldfish-model && claude plugin install egm@egm`
- Codex:
  `codex plugin marketplace add google/elephant-goldfish-model && codex plugin add egm@egm`

Its skills are user-only, so the repo wraps them in skills agents can pick on
their own:

- `design-brainstorm`: rough idea to brief
- `design-draft`: brief to design doc
- `design-review`: zero-context review of a design doc
- `design-drift`: design docs vs code

EGM artifact directory: docs/egm

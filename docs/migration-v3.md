# Migrating to v3

This guide is for workflows that use `@v2` or `@main`.

## Upgrade

```yaml
# Before
- uses: nabondance/trailhead-stats@v2
# After
- uses: nabondance/trailhead-stats@v3
```

Most users have nothing else to do. That is the case if your workflow sets
`trailhead-username` and `display-type`, and does not use `output-only`,
`no-commit`, `display-type: output` or the `stats` output. On a self-hosted
runner, also check [Runtime](#runtime).

## Breaking changes

### The card is the default

Since v3.9, a workflow without `display-type` draws the card. To keep the text:

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'text'
```

The card needs more than the text. Keep the text, or change your workflow, in
these cases:

- **The runner has no Chrome:** the step fails. See
  [Card browser](card.md#card-browser).
- **Several steps in the same repository:** they write the same two images, so
  the last one wins. Give each step its own `card-path`.
- **`commit: false`, and you commit yourself:** also add the images of
  `card-path`, `images` by default, to your commit.
- **Git ignores the images, or a sparse checkout leaves them out:** the step
  fails. Use a `card-path` that git accepts.
- **The file is also shown outside GitHub**, for example on a MkDocs site: with
  `file-format: md`, both cards show, light and dark. Use `file-format: html`.

### `no-commit` is replaced by `commit`

```yaml
# Before
with:
  trailhead-username: 'your_trailhead_username'
  no-commit: true
```

```yaml
# After
with:
  trailhead-username: 'your_trailhead_username'
  commit: false
```

### `output-only` is removed

```yaml
# Before
with:
  trailhead-username: 'your_trailhead_username'
  output-only: true
```

If you only need the data, use `display-type: output`:

```yaml
# After
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'output'
```

If you need the rendered text or card, use `commit: false`:

```yaml
# After
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'card'
  commit: false
```

What differs from v2:

- `output-only: true` rendered the text or card, left your display file alone
  and put the rendered content in `stats`. In v3, `stats` never holds rendered
  content.
- `display-type: output` renders nothing and writes no file. It only sets
  `stats`.
- `commit: false` renders, then updates the display file (and the card images)
  in the workspace, without committing. Read the display file to get the
  rendered content.

`display-type: output` also no longer updates the display file or commits when
it is used without `output-only`.

### Removed inputs fail the step

If `no-commit` or `output-only` is still set to anything but `false`, the step
fails on purpose, so that it never commits by mistake. Set to `false`, it only
logs a warning: delete the line.

### `stats` is now JSON

In v2, `stats` was base64 encoded and held the rendered content, or the data
with `display-type: output`. In v3, it is plain JSON, the same for every
`display-type`.

```yaml
# Before
- uses: nabondance/trailhead-stats@v2
  id: trailhead
  with:
    trailhead-username: 'your_trailhead_username'
    display-type: 'output'
- run: echo "$STATS" | base64 --decode | jq .points
  env:
    STATS: ${{ steps.trailhead.outputs.stats }}
```

```yaml
# After
- uses: nabondance/trailhead-stats@v3
  id: trailhead
  with:
    trailhead-username: 'your_trailhead_username'
    display-type: 'output'
- run: echo "$POINTS points"
  env:
    POINTS: ${{ fromJSON(steps.trailhead.outputs.stats).points }}
```

Several fields are renamed or nested. For example, `nbBadges` is now
`badges.count`. See [the shape of `stats`](../README.md#outputs).

Read only the fields you need. A profile with many badges gives a large string,
and Linux caps one environment variable at 128 KB.

### `trailhead-username` has no default

It was `username`. The step now fails if you do not set it.

## Runtime

The action runs on Node 24. GitHub-hosted runners need nothing. A self-hosted
runner must be
[v2.327.1](https://github.com/actions/runner/releases/tag/v2.327.1) or later.
Node 24
[does not run](https://github.blog/changelog/2025-09-19-deprecation-of-node-20-on-github-actions-runners/)
on macOS 13.4 or older, and does not officially support ARM32.

## Other changes you may notice

Runs and errors:

- The step fails, and nothing is written or committed, when Trailhead returns an
  error or incomplete data (after retries), when the profile is private, when an
  input is invalid or when the card cannot be rendered.

Commits and paths:

- The commit holds only your display file and, for a card, its two images. Other
  files in `card-path` are no longer committed.
- The commit goes to the checked out branch, not to the branch that triggered
  the workflow. They differ if `actions/checkout` sets another `ref`.
- The action no longer changes your git user or the `origin` URL. A later step
  that commits or pushes must set up its own.
- The credentials of `actions/checkout` now come before a `GITHUB_TOKEN` set in
  `env`. To push with a PAT, use the [`token`](../README.md#inputs) input.
- `display-file` and `card-path` must stay inside the repository. With
  `commit: false`, `card-path` can be any folder.
- Card links are now relative to the display file, so a display file in a
  subfolder shows its card.

Rendering:

- Since v3.4, the card has [a new look](card.md#card-style), with icons and
  dates. To keep the previous one, set `card-style: classic`.
- Since v3.4, the card images have twice as many pixels, so they are sharp on
  every screen, and about 2.5 times heavier. To keep the previous size, set
  [`card-resolution: standard`](card.md#card-resolution).
- Since v3.4, a click on the card opens the Trailhead profile with
  `file-format: md` too. To remove this link, set
  [`card-link: none`](card.md#card-link).
- The card has rounded, transparent corners.
- The card header shows the number of completed trails.
- The latest stamp now shows on the card, and the number of stamps in the text
  display.
- Custom skill colors work without the leading `#`.

Self-hosted runners:

- The browser is no longer expected at `/usr/bin/chromium-browser` only. See
  [Card browser](card.md#card-browser).
- Behind a proxy, `HTTPS_PROXY` needs a runner that ships Node 24.14.0 or later.
  Otherwise the action warns and does not use the proxy.

## New in v3

- [`commit`](../README.md#inputs): update the file without committing it.
- [`branch`](../README.md#writing-to-another-branch): commit to another branch.
- [`card-branch`](card.md#cards-on-their-own-branch): keep the card images out
  of your history.
- [`commit-message`](../README.md#commit-message): choose the commit message.
- [`token`](../README.md#inputs): push with a PAT, for a protected branch.
- [`stats`](../README.md#outputs): use your stats in later steps.
- [`card-style`](card.md#card-style): pick the modern or the classic look.
- [`CHROME_PATH`](card.md#card-browser): pick the browser for the card.
- [Configurator](https://nabondance.github.io/Trailhead-Stats/): choose your
  options, see the card, then copy the workflow.

# Trailhead Stats GitHub Action

![GitHub release](https://img.shields.io/github/v/release/nabondance/Trailhead-Stats?sort=semver)
[![MegaLinter](https://github.com/nabondance/Trailhead-Stats/actions/workflows/mega-linter.yml/badge.svg)](https://github.com/nabondance/Trailhead-Stats/actions/workflows/mega-linter.yml)
![CI](https://github.com/nabondance/Trailhead-Stats/actions/workflows/ci.yml/badge.svg)
[![codecov](https://codecov.io/gh/nabondance/Trailhead-Stats/branch/main/graph/badge.svg)](https://codecov.io/gh/nabondance/Trailhead-Stats)
[![Used by](https://dependents.info/nabondance/Trailhead-Stats/badge?label=used%20by)](https://github.com/nabondance/Trailhead-Stats/network/dependents)

<img src="images/readme/THS_logo.svg" alt="Trailhead Stats Logo" width="200">

## Description

**Trailhead Stats** is a GitHub Action created to dynamically display Trailhead
statistics based on a specified Trailhead username. This action can be used to
showcase your Trailhead achievements, such as badges, points and more, directly
in your GitHub repository's README or other Markdown files.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/readme/card-style-modern-dark.png">
  <img src="images/readme/card-style-modern-light.png" alt="Trailhead Stats card with the rank, the latest achievements, the top skills and the certifications" width="500">
</picture>

## Setting up with an AI assistant

Paste this prompt into your AI assistant:

```text
Set up the Trailhead Stats GitHub Action in my repository. First read
https://raw.githubusercontent.com/nabondance/Trailhead-Stats/main/docs/ai-setup.md
and follow it. Ask me for my Trailhead username.
```

The [setup guide for AI assistants](docs/ai-setup.md) has the inputs, ready to
copy workflows and common errors.

## Usage

### Prerequisites

For the standard use case of having your Trailhead Stats displayed on your
GitHub homepage, you need:

- [Personalized Profile Readme](https://docs.github.com/en/account-and-profile/setting-up-and-managing-your-github-profile/customizing-your-profile/managing-your-profile-readme)
- [Basic GitHub Actions knowledge](https://docs.github.com/en/actions/quickstart)

If you're lost, follow the [quickstart documentation](./QUICKSTART.md).

### GitHub Action

To use this action in your workflow, check out your repository, then add the
action. The job needs `contents: write` to commit:

```yaml
jobs:
  update-stats:
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@v4
      - uses: nabondance/trailhead-stats@v3
        with:
          trailhead-username: 'your_trailhead_username'
          display-type: 'card' # Optional
          display-file: 'README.md' # Optional
          file-format: 'md' # Optional
```

This will fetch your Trailhead stats and display them in the specified format.

### Special Tags in Display File

To insert the Trailhead stats into your display-file (like README.md), you need
to place special comment tags in your file. These tags define where the
Trailhead stats will be inserted or updated.

Insert the following tags in your file:

```markdown
<!--TH_Stats:start-->
<!--TH_Stats:end-->
```

The action will automatically update the content between these tags with the
latest Trailhead stats. Ensure these tags are in place for the action to work
correctly.

### Example Workflow

Here's an example of a complete workflow using the Trailhead Stats action:

```yaml
name: Update Trailhead Stats

on:
  schedule:
    - cron: '0 0 * * *' # Runs daily

jobs:
  update-stats:
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - name: Checkout
        uses: actions/checkout@v4
      - uses: nabondance/trailhead-stats@v3
        with:
          trailhead-username: 'your_trailhead_username'
          display-type: 'card'
```

This workflow will update your Trailhead stats in your repository's README.md
daily. It is also available as a file to copy:
[docs/example-workflow.yml](docs/example-workflow.yml).

## Inputs

| Input Name           | Kind       | Description                                                                                                             | Default                             |
| -------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `trailhead-username` | Required   | The username on Trailhead.                                                                                              |                                     |
| `display-file`       | Config     | The file to update for displaying the Trailhead stats.                                                                  | `README.md`                         |
| `file-format`        | Config     | Format of the file. Options: `md`, `html`.                                                                              | `md`                                |
| `locale`             | Preference | Format of numbers and dates, such as `en-US`, `de` or `pt-BR`. See Locale.                                              |                                     |
| `card-path`          | Config     | Folder path to save the card                                                                                            | `images`                            |
| `display-type`       | Preference | The type of display output. Options: `text`, `card`, `output`.                                                          | `text`                              |
| `dark-style`         | Preference | The kind of dark theme. Options: `dimmed`, `dark`, `high-contrast`                                                      | `dimmed`                            |
| `card-background`    | Preference | The background of both cards. Options: `theme`, `transparent`, `topographic`, `mountains`, `night-sky`. See Card theme. | `theme`                             |
| `card-glow`          | Preference | A soft light behind the icons of both cards. Options: `hidden`, `visible`. See Card theme.                              | `hidden`                            |
| `card-format`        | Preference | The file format of both cards. Options: `png`, `svg`. See SVG card.                                                     | `png`                               |
| `card-resolution`    | Preference | Pixel density of both PNG cards. Options: `standard`, `high`, `xhigh`. See Card resolution.                             | `high`                              |
| `card-link`          | Preference | The page a click on the card opens. Options: `none`, `profile`. See Card link.                                          | `profile`                           |
| `card-layout`        | Preference | The layout of both cards. Options: `full`, `compact`. See Compact layout.                                               | `full`                              |
| `card-style`         | Preference | The style of both cards. Options: `modern`, `classic`. See Card style.                                                  | `modern`                            |
| `show-counter`       | Preference | The style of the counters in the header of both cards. Options: `hidden`, `pill`, `stat`, `label`. See Counters.        | `hidden`                            |
| `show-counter-list`  | Preference | The counters to show, in order. See Counters.                                                                           | `badges,superbadges,certifications` |
| `show-*`             | Preference | On a card, customize the element. See Card Display customization.                                                       |                                     |
| `commit`             | Config     | Commit and push the updated file. `false` updates it in the workspace only.                                             | `true`                              |
| `token`              | Config     | Token used to push. Empty uses the `actions/checkout` credentials; set a PAT for a protected branch.                    |                                     |
| `commit-message`     | Config     | Message of the commit. `{file}` is replaced with the display file path. See Commit message.                             | `Update Trailhead Stats in {file}`  |
| `branch`             | Config     | Existing branch to commit to, instead of the checked out one. See Writing to another branch.                            |                                     |

### Locale

`locale` sets the format of numbers and dates with a
[BCP 47](https://www.rfc-editor.org/info/bcp47) tag such as `en-US`, `de` or
`pt-BR`. It applies to both card layouts and to the text display. The labels
stay in English, and the `stats` output does not change.

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  locale: 'de'
```

Left empty, numbers use the French format (`12 345`), dates use the US format
(`March 3, 2027`), and the counts and points of the text display are written
without separators (`12345`).

### Commit message

`commit-message` sets the message of the commit that updates your file. The
`{file}` placeholder is replaced with the path of `display-file`, relative to
the repository, so the default gives `Update Trailhead Stats in README.md`.

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  commit-message: 'docs: refresh Trailhead stats in {file}'
```

The message must be a single line (no line breaks or control characters) of at
most 256 characters. Leading and trailing spaces are trimmed.

### Writing to another branch

By default the stats are committed to the branch the workflow checked out. Set
`branch` to commit them to another branch of the same repository instead, for
example to keep the daily commits off `main` or to update a `gh-pages` site.

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'card'
  branch: 'gh-pages'
```

- The branch must already exist on `origin`, with the display file and its tags.
  The action never creates a branch and never force-pushes.
- The action fetches the branch itself, so the default `actions/checkout`
  (shallow, one branch) is enough. The job still needs `contents: write`, and a
  protected target branch needs a `token` allowed to push to it.
- The display file and the card images are read, written and committed on that
  branch only. Your other branches are not touched.
- The branch is checked out for this step only. Once the push is done, or if the
  step fails, the original checkout is restored, so later steps of the job never
  run the code of that branch. If it cannot be restored, the step fails.
- It is refused in `pull_request*` workflows, where pull request code may
  already have run. Use `schedule`, `push` or `workflow_dispatch`.
- The workspace must have no uncommitted changes to tracked files, otherwise the
  step fails before any file is written. With `commit: false`, the updated file
  is discarded when the checkout is restored.

## Outputs

### `stats`

The fetched Trailhead stats as JSON, the same for every `display-type`. With
`display-type: output`, the action only sets this output: no file is updated and
nothing is committed.

Every key is always present, and a missing value is `null`. `superbadges` and
`eventBadges` have the same shape as `badges`. `agentblazer` is the highest
level earned in the current edition, with its medal as `imageUrl`, or `null` if
there is none.

```json
{
  "username": "your-username",
  "rank": "Double Star Ranger",
  "rankIconUrl": "https://...",
  "points": 123456,
  "trails": 45,
  "agentblazer": {
    "title": "Legend",
    "level": 3,
    "edition": "2026",
    "imageUrl": "https://..."
  },
  "badges": {
    "count": 321,
    "latest": "Apex Basics",
    "items": [{ "title": "Apex Basics", "iconUrl": "...", "webUrl": "..." }]
  },
  "superbadges": { "count": 0, "latest": null, "items": [] },
  "eventBadges": { "count": 0, "latest": null, "items": [] },
  "certifications": {
    "count": 1,
    "latest": "Platform Administrator",
    "items": [
      {
        "title": "Platform Administrator",
        "dateCompleted": "2023-03-15",
        "status": "Active",
        "maintenanceDueDate": "2027-4-16",
        "dateExpired": null,
        "iconUrl": "..."
      }
    ]
  },
  "stamps": {
    "count": 1,
    "latest": "Dreamforce",
    "items": [
      {
        "title": "Dreamforce",
        "eventDate": "2024-09-17",
        "location": "San Francisco",
        "iconUrl": "..."
      }
    ]
  },
  "skills": [{ "name": "Apex", "points": 50000 }]
}
```

The dates are the raw Trailhead values, and a month or a day can have one digit.
Active and retired certifications can have a `maintenanceDueDate` or a
`dateExpired` too. Maintenance is due only when `status` is `Maintenance Due`.

Give the step an `id` and read the fields with `fromJSON`:

```yaml
- uses: nabondance/trailhead-stats@v3
  id: trailhead
  with:
    trailhead-username: 'your_trailhead_username'
    display-type: 'output'
- run: echo "$POINTS points"
  env:
    POINTS: ${{ fromJSON(steps.trailhead.outputs.stats).points }}
```

A profile with many badges gives a large string. Read the fields you need with
`fromJSON` rather than putting the whole output in one environment variable:
Linux caps one environment string at 128 KB.

Titles and names in `stats` come from Trailhead: pass them to a script through
`env:`, as above. Never write `${{ }}` with them directly inside `run:`, where
the shell would execute what they contain.

## Visual display in your file

| Display Type | Example Light Theme                                                    | Example Dark Theme                                                   |
| ------------ | ---------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `text`       | <img src="images/readme/text_light.png" alt="Text Light" width="300"/> | <img src="images/readme/text_dark.png" alt="Text Dark" width="300"/> |
| `card`       | <img src="images/readme/card_light.png" alt="Card Light" width="300"/> | <img src="images/readme/card_dark.png" alt="Card Dark" width="300"/> |
| `output`     | No visual: only the `stats` output                                     | No visual: only the `stats` output                                   |

## Card features

### Card Display customization

Theses inputs allows you to select what is displayed and how.

| Input Name                       | Description                                           | Options                                       | Default   |
| -------------------------------- | ----------------------------------------------------- | --------------------------------------------- | --------- |
| `show-mvp`                       | Display or hide the Salesforce MVP status.            | `hidden`, `visible`                           | `visible` |
| `show-agentblazer`               | Display or hide the Agentblazer level.                | `hidden`, `visible`                           | `hidden`  |
| `show-sfdx-hardis`               | Display or hide the sfdx-hardis training badge.       | `hidden`, `visible`                           | `hidden`  |
| `show-next-rank`                 | Display or hide the next rank progress.               | `hidden`, `visible`                           | `hidden`  |
| `show-skill`                     | Display or hide the skill bar.                        | `hidden`, `visible`                           | `visible` |
| `show-skill-number`              | The max number of skills to display in the card.      | any number                                    | `5`       |
| `show-skill-theme`               | Color theme for the skills in the card.               | see Card skill theme                          | `default` |
| `show-skill-custom-color-high`   | Hexadecimal color of the highest skills               | any valid hexadecimal                         | ``        |
| `show-skill-custom-color-medium` | Hexadecimal color of the medium skills                | any valid hexadecimal                         | ``        |
| `show-skill-custom-color-low`    | Hexadecimal color of the lowest skills                | any valid hexadecimal                         | ``        |
| `show-certification-latest`      | Display or hide the latest certification.             | `hidden`, `visible`                           | `visible` |
| `show-certification-maintenance` | Display or hide the maintenance due dates.            | `hidden`, `visible`                           | `hidden`  |
| `certification-expired`          | How to show the expired certifications.               | `visible`, `dimmed`, `hidden`                 | `visible` |
| `certification-retired`          | How to show the retired certifications.               | `visible`, `dimmed`, `hidden`                 | `visible` |
| `certification-sort`             | Order of the certifications, by completion date.      | `default`, `newest`, `oldest`                 | `default` |
| `show-certification-limit`       | Max number of certifications to draw, see Icon limit. | empty (no limit), or a positive integer       | ``        |
| `show-badge-latest`              | Display or hide the latest badge.                     | `hidden`, `visible`                           | `visible` |
| `show-badge-limit`               | Max number of badges to draw, see Icon limit.         | empty (no limit), or a positive integer       | ``        |
| `show-superbadge-latest`         | Display or hide the latest superbadge.                | `hidden`, `visible`                           | `visible` |
| `show-superbadge-limit`          | Max number of superbadges to draw, see Icon limit.    | empty (no limit), or a positive integer       | ``        |
| `show-event-badge-latest`        | Display or hide the latest event badge.               | `hidden`, `visible`                           | `visible` |
| `show-event-badge-limit`         | Max number of event badges to draw, see Icon limit.   | empty (no limit), or a positive integer       | ``        |
| `show-stamp-latest`              | Display or hide the latest stamp.                     | `hidden`, `visible`                           | `visible` |
| `show-stamp-group`               | Group the stamps, see Stamp categories.               | `none`, `category`                            | `none`    |
| `show-stamp-limit`               | Max number of stamps to draw, see Icon limit.         | empty (no limit), or a positive integer       | ``        |
| `show-certification`             | How to display the certifications.                    | `hidden`, `icon`, `table`, `detail`, `number` | `detail`  |
| `show-badge`                     | How to display the badges.                            | `hidden`, `icon`, `table`, `detail`, `number` | `hidden`  |
| `show-superbadge`                | How to display the superbadges.                       | `hidden`, `icon`, `table`, `detail`, `number` | `icon`    |
| `show-event-badge`               | How to display the event badges.                      | `hidden`, `icon`, `table`, `detail`, `number` | `icon`    |
| `show-stamp`                     | How to display the stamps.                            | `hidden`, `icon`, `table`, `detail`, `number` | `table`   |

`show-mvp`, `show-agentblazer`, `show-sfdx-hardis` and `show-next-rank` also add
their line to the `text` display:

- `show-mvp` shows an `MVP` label next to your rank if you are a Salesforce MVP,
  and nothing if you are not, so it is on by default. The status comes from the
  Trailblazer Community, which is read-only since October 30, 2026: if it stops
  answering, nothing is shown and the rest is updated as usual.
- `show-agentblazer` shows the highest Agentblazer level earned in the current
  edition, with its medal on the card. Nothing is shown if none is earned yet.
- `show-sfdx-hardis` shows the highest level earned in the
  [sfdx-hardis training](https://sfdx-hardis-training.cloudity.com) of Cloudity,
  with its badge on the card. It is a training, so it does not count as a
  certification. It is read from the training site: without a badge, or if the
  site does not answer, nothing is shown and the rest is updated as usual.
- `show-next-rank` shows the points and badges still needed for the next rank,
  with a progress bar on the card. A rank needs both, so the bar follows the one
  that is the furthest behind. Nothing is shown at the top rank.

The certification options only change the card. The text display and the `stats`
output always cover every certification.

- `show-certification-maintenance: visible` needs `show-certification: detail`,
  the only display with a text per certification. A certification with the
  `Maintenance Due` status then shows `Maintenance due by March 3, 2027`.
- `dimmed` shows the logo in grayscale (expired) or at 50% opacity (retired).
- `hidden` removes the certifications from the list, from its count and from the
  "Last Certification" line, which then shows the latest one left.
- `certification-sort: default` keeps the Trailhead order. With `newest` or
  `oldest`, certifications without a completion date come last.

You can see how the stat will look depending on the display option:

| Selected Display Option | Example                                                                  |
| ----------------------- | ------------------------------------------------------------------------ |
| `hidden`                | <img src="images/readme/display_hidden.png" alt="hidden" width="300"/>   |
| `visible`               | <img src="images/readme/display_visible.png" alt="visible" width="300"/> |
| `icon`                  | <img src="images/readme/display_icon.png" alt="icon" width="300"/>       |
| `table`                 | <img src="images/readme/display_table.png" alt="table" width="300"/>     |
| `detail`                | <img src="images/readme/display_detail.png" alt="detail" width="300"/>   |
| `number`                | <img src="images/readme/display_number.png" alt="number" width="300"/>   |

### Icon limit

By default, a section draws all its items. Set its limit to keep the card short:

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'card'
  show-badge: 'icon'
  show-badge-limit: '10'
```

- The first items are kept, in the order of the card. For the certifications,
  that is after `certification-expired`, `certification-retired` and
  `certification-sort`.
- A "+X" tile, in the shape of the icons, follows them for the other ones. It is
  a "+X" row with `detail`. The title keeps the full count: "42 Badges" with 10
  icons ends with "+32".
- With `icon`, 11 icons and the tile fill one line.
- With `show-stamp-group: category`, `show-stamp-limit` applies to each list.
- A PNG card above 16,384 px of height, about 110 rows with `detail`, is not
  drawn correctly. The log then has a warning: set a limit, or use
  `card-format: svg`.
- The limits have no effect on the `number` and `hidden` displays, the text
  display and the `stats` output.

### Stamp categories

With `show-stamp-group: category`, the card splits the stamps into up to four
lists, each with its own count, displayed as set by `show-stamp`:

1. **Agentforce FDE**: only the highest level.
2. **Implementation Ready**: only the latest year of each product.
3. **Event**: every event, in person or virtual.
4. **Other**: every other stamp.

A list without stamps is not displayed. The latest stamp, the text display and
the `stats` output still cover every stamp.

### Compact layout

Set `card-layout: compact` to get a small landscape card, with a fixed content:

- the rank, with its logo
- the number of badges, points and trails
- the top 3 skills
- the certification count and icons

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'card'
  card-layout: 'compact'
```

These inputs still change the compact card:

| Input Name                                                                     | Effect on the compact card                        |
| ------------------------------------------------------------------------------ | ------------------------------------------------- |
| `dark-style`, `card-background`, `card-glow`, `card-format`, `card-resolution` | Same as on the full card.                         |
| `card-link`                                                                    | Same as on the full card.                         |
| `locale`                                                                       | Same as on the full card.                         |
| `card-style`                                                                   | Changes the type only.                            |
| `show-counter`, `show-counter-list`                                            | Counters replace the badges, points and trails.   |
| `show-skill`                                                                   | `hidden` removes the skills.                      |
| `show-skill-theme`, `show-skill-custom-color-*`                                | Same as on the full card.                         |
| `show-certification`                                                           | `hidden` removes the certifications.              |
| `certification-expired`, `certification-retired`, `certification-sort`         | Same as on the full card.                         |
| `show-certification-limit`                                                     | Max number of icons. Empty draws up to two lines. |

- Every other `show-*` input is ignored, `show-skill-number` included. Any value
  of `show-certification` other than `hidden` gives the icons.
- Without a limit, up to 12 certifications are drawn. With more, the first 11
  are followed by a "+X" tile. A limit above 11 can make the card taller.
- A block without data is not displayed.

### Card resolution

By default, the card images have twice as many pixels as their displayed size,
so they stay sharp on a high density screen, such as a Retina display. Set
`card-resolution` to draw fewer or more pixels, at the same displayed size:

| `card-resolution` | Image width | Weight of a long card | Weight of a compact card |
| ----------------- | ----------- | --------------------- | ------------------------ |
| `standard`        | 840 px      | 1.3 MB                | 90 KB                    |
| `high`            | 1680 px     | 3.4 MB                | 240 KB                   |
| `xhigh`           | 2520 px     | 7.3 MB                | 390 KB                   |

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'card'
  card-resolution: 'standard'
```

- Only the resolution you choose is drawn, as two images: the light card and the
  dark card. The weights above are for one image of a real profile.
- The images are committed again only when your card changes, but each version
  stays in the history of your repository. The `show-*-limit` inputs make the
  card lighter.
- `high` is enough for most screens. `standard` was the default before v3.4: it
  is lighter, but looks blurry on a high density screen.
- A very tall card gets a lower resolution, with a warning in the log: `high`
  stops at 6000 px of card height and `xhigh` at 4000 px.
- Above `standard`, the images are written as HTML tags with a width of 840 px,
  with `file-format: md` too.

### SVG card

Set `card-format: svg` to get both cards as SVG images. The texts are sharp at
every size, and the file is less than half the weight of the default PNG:

| Format                          | Weight of a long card | Weight of a compact card |
| ------------------------------- | --------------------- | ------------------------ |
| `svg`                           | 1.6 MB                | 110 KB                   |
| `png`, `card-resolution: high`  | 3.4 MB                | 240 KB                   |
| `png`, `card-resolution: xhigh` | 7.3 MB                | 390 KB                   |

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'card'
  card-format: 'svg'
```

- The cards are named `TScard-light.svg` and `TScard-dark.svg`. The action
  updates the links in your file, but it keeps the PNG cards that are already in
  your repository: you can delete them.
- `card-resolution` has no effect. The icons are embedded with twice as many
  pixels as they are wide, enough for most screens.
- The icons make the weight: a card with hundreds of them can reach 10 MB. The
  `show-*-limit` inputs make it lighter.
- With `card-style: classic`, the font is the one of the visitor, Arial or a
  similar one, so a text can be a little wider or narrower. `card-style: modern`
  embeds its font.
- GitHub shows the card in a README and on the page of the file. The raw file,
  opened alone in a browser, has no icons, because GitHub blocks them there.

### Card link

A click on the card opens your Trailhead profile, with `file-format: md` and
`html`. Set `card-link: none` for a card without this link:

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'card'
  card-link: 'none'
```

- Before v3.4, only `file-format: html` had the link. With `md`, the first run
  adds it to your file.
- With `none` and `file-format: md`, GitHub opens the image itself on a click.
- With `md`, the address of the profile ends with `#gh-light-mode-only` or
  `#gh-dark-mode-only`. GitHub needs it to show one card only, and the profile
  page ignores it.

### Counters

Set `show-counter` to draw counters in the header of both cards. They replace
the line of badges, points and trails. `hidden` keeps that line.

| `show-counter` | Example                                                                        |
| -------------- | ------------------------------------------------------------------------------ |
| `pill`         | <img src="images/readme/counter-pill.png" alt="Colored pills" width="500"/>    |
| `stat`         | <img src="images/readme/counter-stat.png" alt="Large numbers" width="500"/>    |
| `label`        | <img src="images/readme/counter-label.png" alt="Two-part labels" width="500"/> |

`show-counter-list` picks the counters, separated by commas, and their order:

| Name                   | Counter                                                     |
| ---------------------- | ----------------------------------------------------------- |
| `badges`               | Badges                                                      |
| `superbadges`          | Superbadges                                                 |
| `certifications`       | Certifications, without the ones the card hides             |
| `trails`               | Completed trails                                            |
| `points`               | Points                                                      |
| `stamps`               | Stamps                                                      |
| `fde-level`            | Highest Agentforce FDE level                                |
| `implementation-ready` | Number of Implementation Ready products, one stamp for each |

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'card'
  show-counter: 'label'
  show-counter-list: 'certifications, superbadges, badges, points'
```

A counter without a value, or at 0, is not drawn. An unknown name fails the
step. The text display and the `stats` output ignore these inputs.

### Card style

Both cards use the `modern` style by default. Set `card-style: classic` for the
look they had before v3.4:

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'card'
  card-style: 'classic'
```

| Style     | Light                                                                                         | Dark                                                                                        |
| --------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `modern`  | <img src="images/readme/card-style-modern-light.png" alt="Modern card, light" width="400"/>   | <img src="images/readme/card-style-modern-dark.png" alt="Modern card, dark" width="400"/>   |
| `classic` | <img src="images/readme/card-style-classic-light.png" alt="Classic card, light" width="400"/> | <img src="images/readme/card-style-classic-dark.png" alt="Classic card, dark" width="400"/> |

With `modern`:

- "Latest achievements" shows each item with its icon, and certifications and
  stamps with their date. The `show-*-latest` inputs still pick the items.
- Section titles have no colon, and `detail` rows show the status under the
  title.
- On the compact card, only the type changes.
- The font is [Figtree](https://github.com/erikdkennedy/figtree), embedded in
  the card under the [SIL Open Font License 1.1](src/card/fonts/OFL.txt).

### Card theme

#### Dark Theme Styles

According to GitHub, there is different dark themes styles that you can also
select using the input `dark-style`:

| Dark Style      | Example                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------- |
| `dimmed`        | <img src="images/readme/theme-dark_dimmed.png" alt="dimmed" height="100"/>               |
| `dark`          | <img src="images/readme/theme-dark_dark.png" alt="dark" height="100"/>                   |
| `high-contrast` | <img src="images/readme/theme-dark_high-contrast.png" alt="high-contrast" height="100"/> |

#### Transparent Background

By default, each card has the background color of its theme. Set
`card-background: transparent` to remove it from both cards, so the page shows
through:

- Text, lines and skill bars keep the colors of the theme.
- The blocks of the `detail` display keep their own background. On the dark
  card, they are the only thing that `dark-style` still changes.
- Keep the two images that the action writes, one per GitHub theme: a
  transparent light card is not readable on a dark page, and the other way
  around.

#### Icon glow

Set `card-glow: visible` to put a soft light behind the icons of both cards:
rank logo, Agentblazer medal, certifications, badges, superbadges and stamps. It
has the color of your Trailhead rank.

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'card'
  card-glow: 'visible'
```

- With the `icon` and `table` displays, each list glows as one group.
- With the `detail` display, a `dimmed` logo can lose its glow.

#### Generative Backgrounds

Set `card-background` to `topographic`, `mountains` or `night-sky` to draw a
background from your profile. It is unique to your username, and it changes as
you earn more:

| Background    | Light                                                                                                       | Dark                                                                                                      |
| ------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `topographic` | <img src="images/readme/background-topographic-light.png" alt="topographic background, light" width="300"/> | <img src="images/readme/background-topographic-dark.png" alt="topographic background, dark" width="300"/> |
| `mountains`   | <img src="images/readme/background-mountains-light.png" alt="mountains background, light" width="300"/>     | <img src="images/readme/background-mountains-dark.png" alt="mountains background, dark" width="300"/>     |
| `night-sky`   | <img src="images/readme/background-night-sky-light.png" alt="night sky background, light" width="300"/>     | <img src="images/readme/background-night-sky-dark.png" alt="night sky background, dark" width="300"/>     |

| Your profile          | `topographic`             | `mountains`           | `night-sky`     |
| --------------------- | ------------------------- | --------------------- | --------------- |
| Rank                  | Colors                    | Colors, mountain size | Colors          |
| Badges                | Contour lines             | Trees                 | Stars           |
| Superbadges           | Summits                   | Not drawn             | Brightest stars |
| Trails                | Paths between the summits | Number of ridges      | Shooting stars  |
| Active certifications | Colored areas             | Colored crests        | Constellations  |

- Active certifications have one color per product, such as Platform or Sales.
- On the dark card, the art is drawn over the color set by `dark-style`.
- Text keeps a halo in the color of the card, so it stays readable.
- The art is drawn at the exact size of your card, so it never repeats.
- The images are larger than with a plain background.

#### Skill Themes

You can select the colors of the skills by specifying a theme using the input
`show-skill-theme`:

| Skill Theme             | Example                                                                                                   |
| ----------------------- | --------------------------------------------------------------------------------------------------------- |
| `default` (light theme) | <img src="images/readme/skill-theme-default-light.png" alt="Skill Theme default" height="50" width="50"/> |
| `default` (dark theme)  | <img src="images/readme/skill-theme-default-dark.png" alt="Skill Theme default" height="50" width="50"/>  |
| `olympic`               | <img src="images/readme/skill-theme-olympic.png" alt="Skill Theme olympic" height="50" width="50"/>       |
| `halloween`             | <img src="images/readme/skill-theme-halloween.png" alt="Skill Theme halloween" height="50" width="50"/>   |
| `winter`                | <img src="images/readme/skill-theme-winter.png" alt="Skill Theme winter" height="50" width="50"/>         |
| `spring`                | <img src="images/readme/skill-theme-spring.png" alt="Skill Theme spring" height="50" width="50"/>         |
| `summer`                | <img src="images/readme/skill-theme-summer.png" alt="Skill Theme summer" height="50" width="50"/>         |
| `rank`                  | <img src="images/readme/skill-theme-rank.png" alt="Skill Theme rank" height="50" width="50"/>             |

`rank` derives the three colors from your Trailhead rank, for example blue for a
Ranger and magenta for an All Star Ranger (shown here). White text stays
readable on every one of them.

### Card automatism

Theses features doesn't require any configuration, they are fully automatic

- Card is displayed inside the file selected by `display-file`, with the correct
  format set by `file-format`.
- The card won't display empty blocs (Certifications, Superbadges, Stamps).
- The Card will be displayed on light or dark theme based on the GitHub theme of
  the user.
- If all the custom skill colors aren't set, it will use the specified theme or
  default theme if none.

### Card browser

The card is rendered by a headless Chrome or Chromium found on the runner. On
`ubuntu-latest` there is nothing to set up. The action uses the first of:

1. the `PUPPETEER_EXECUTABLE_PATH` environment variable,
2. the `CHROME_PATH` environment variable,
3. the first existing usual install path: `/usr/bin/google-chrome`,
   `/usr/bin/google-chrome-stable`, `/usr/bin/chromium-browser`,
   `/usr/bin/chromium`, then the default macOS (Chrome or Homebrew Chromium) and
   Windows Chrome locations.

A variable pointing at a missing file, a folder or a non-executable file is
skipped. If no browser is found, the step fails with the list of paths tried. On
another runner, install Chrome and point the action at it:

```yaml
- uses: browser-actions/setup-chrome@v1
  id: setup-chrome
- uses: nabondance/trailhead-stats@v3
  env:
    CHROME_PATH: ${{ steps.setup-chrome.outputs.chrome-path }}
  with:
    trailhead-username: 'your-username'
    display-type: 'card'
```

### Card UI display examples

There are countless permutations possible.
[Here are some examples with inputs and card results](card-examples.md).

## Versions

The current major version is v3. Pin a
[released version](https://github.com/nabondance/Trailhead-Stats/releases). The
major version tag gets all new features and fixes of that major. Breaking
changes only come in a new major version.

`uses: nabondance/trailhead-stats@v3`

If you want a specific version, you can specify it:

`uses: nabondance/trailhead-stats@v3.0.0`

Coming from v2? Follow the [migration guide](docs/migration-v3.md).

`@main` is not supported. It can change at any time, and its build is only
updated at release time, so it may not match the code or this README.

## How it Works

1. Query the trailhead information of the specified username
1. Generate an html/css page depending on the show-\* inputs
1. Screenshot the html/css page
1. Update the specified display-file with the screenshots links
1. Commit and push the changes to the repo

## Troubleshooting

Having issues with the Trailhead Stats GitHub Action? Here are some common
problems and their solutions:

### Common Issues

#### 1. **Stats Not Updating**

**Problem:** The Trailhead stats in the README file are not updating.

**Solution:** Ensure that the `<!--TH_Stats:start-->` and `<!--TH_Stats:end-->`
tags are correctly placed in your `display-file`. The action updates the content
between these tags.

---

#### 2. **Git Command Fails**

**Problem:** The Git commands fails during execution.

**Solution:** Check the error message:

- **Permission denied (403):** grant `contents: write` to the job in your
  workflow.
- **Protected branch:** the workflow token cannot push there. Set the `token`
  input to a PAT that can.
- **Git LFS:** with the `token` input, the LFS upload hook does not run. Give
  the token to `actions/checkout` instead.
- **SSH or other remote:** the `token` input only works with an HTTPS remote on
  your GitHub server. With SSH, remove it to push with the key.
- **TLS verification disabled:** the `token` input is refused when git is
  configured with `http.sslVerify=false` or `GIT_SSL_NO_VERIFY`.
- **Detached HEAD:** the workflow checked out a pull request or a tag. Run it on
  a branch (`schedule`, `push` or `workflow_dispatch`), or set `commit: false`.
- **Must stay inside the repository:** `display-file` and `card-path` must point
  inside the checked-out repository. With `commit: false`, `card-path` can be
  any folder.

---

#### 3. **GitHub Action Fails**

**Problem:** The GitHub Action fails during execution.

**Solution:** Check the action logs in your repository's "Actions" tab for
specific error messages. Common issues include incorrect input parameters or
network issues.

---

#### 4. **Incorrect Trailhead Username**

**Problem:** The stats displayed do not match your Trailhead profile.

**Solution:** Verify that the `trailhead-username` input is correctly set to
your Trailhead username. The username should match exactly with your Trailhead
profile.

---

### Advanced Troubleshooting

If you're experiencing other issues, try the following steps:

- **Check GitHub Action Version:** Ensure you are using the latest version of
  the Trailhead Stats GitHub Action.
- **Review Workflow File:** Double-check your workflow file for syntax errors or
  misconfigurations.
- **Manual Trigger:** Try running the workflow manually from the "Actions" tab
  to see if the issue persists.

Still need help? Feel free to open an issue on the
[GitHub repository](https://github.com/nabondance/Trailhead-Stats/issues) with a
detailed description of your problem.

## Customization

You can customize the action by changing the input parameters as per your
requirement.

## Contribution

Contributions to the Trailhead Stats GitHub Action are welcome. Please feel free
to fork the repository, make changes, and create a pull request.

## Abandoned Features

**Feature:** Any stat depending of the earning date of a badge.

**Reason:** Earned Date not available without login.

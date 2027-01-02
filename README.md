# Trailhead Stats GitHub Action

![GitHub release](https://img.shields.io/github/v/release/nabondance/Trailhead-Stats?sort=semver)
[![MegaLinter](https://github.com/nabondance/Trailhead-Stats/actions/workflows/mega-linter.yml/badge.svg)](https://github.com/nabondance/Trailhead-Stats/actions/workflows/mega-linter.yml)
![CI](https://github.com/nabondance/Trailhead-Stats/actions/workflows/ci.yml/badge.svg)
[![codecov](https://codecov.io/gh/nabondance/Trailhead-Stats/branch/main/graph/badge.svg)](https://codecov.io/gh/nabondance/Trailhead-Stats)
[![Used by](https://dependents.info/nabondance/Trailhead-Stats/badge?label=used%20by)](https://github.com/nabondance/Trailhead-Stats/network/dependents)

<img src="images/readme/THS_logo.svg" alt="Trailhead Stats Logo" width="200">

**Trailhead Stats** shows your Salesforce Trailhead achievements on your GitHub
profile, or in any file of a repository: rank, badges, superbadges,
certifications, skills, stamps and more. It runs every day in GitHub Actions, so
your card stays up to date.

**[Make your card with the configurator](https://nabondance.github.io/Trailhead-Stats/)**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/readme/card-style-modern-dark.png">
  <img src="images/readme/card-style-modern-light.png" alt="Trailhead Stats card with the rank, the latest achievements, the top skills and the certifications" width="500">
</picture>

## Make your card

In the [configurator](https://nabondance.github.io/Trailhead-Stats/), choose
your options, see the card change in light and dark, then add the workflow to
your GitHub. No YAML to write. It also gives a prompt with your choices, if you
want your AI assistant to do the setup.

Your Trailhead profile must be public. Your Trailhead username is the last part
of its address: `https://www.salesforce.com/trailblazer/<username>`.

<!-- markdownlint-disable MD034 -->

https://github.com/user-attachments/assets/c38ba9ac-c015-4c2d-8c25-153a21c4f89b

<!-- markdownlint-enable MD034 -->

Other ways to start:

- **You have no profile README yet:** the configurator helps you create it, or
  follow the [quickstart](QUICKSTART.md). It takes 2 minutes.
- **You use an AI assistant:** [give it this prompt](#with-an-ai-assistant).
- **You know GitHub Actions:** [write the workflow by hand](#by-hand).

### With an AI assistant

Paste this prompt into your AI assistant:

```text
Set up the Trailhead Stats GitHub Action in my repository. First read
https://raw.githubusercontent.com/nabondance/Trailhead-Stats/main/docs/ai-setup.md
and follow it. Ask me for my Trailhead username.
```

The [setup guide for AI assistants](docs/ai-setup.md) has the inputs, ready to
copy workflows and common errors.

### By hand

1. Add these two tags to your file, for example the `README.md` of your
   [profile repository](https://docs.github.com/en/account-and-profile/setting-up-and-managing-your-github-profile/customizing-your-profile/managing-your-profile-readme).
   The action replaces everything between them:

   ```markdown
   <!--TH_Stats:start-->
   <!--TH_Stats:end-->
   ```

1. Create `.github/workflows/trailhead-stats.yml` with your Trailhead username
   (also [as a file](docs/example-workflow.yml)):

   ```yaml
   name: Update Trailhead Stats

   on:
     schedule:
       - cron: '0 0 * * *' # Runs daily
     workflow_dispatch: # Lets you run it by hand

   jobs:
     update-stats:
       runs-on: ubuntu-latest
       permissions:
         contents: write
       steps:
         - name: Checkout
           uses: actions/checkout@v7
         - uses: nabondance/trailhead-stats@v3
           with:
             trailhead-username: 'your_trailhead_username'
             display-type: 'card'
   ```

1. In the **Actions** tab, select **Update Trailhead Stats**, then **Run
   workflow**.

## Display types

| Display Type | Example Light Theme                                                    | Example Dark Theme                                                   |
| ------------ | ---------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `card`       | <img src="images/readme/card_light.png" alt="Card Light" width="300"/> | <img src="images/readme/card_dark.png" alt="Card Dark" width="300"/> |
| `text`       | <img src="images/readme/text_light.png" alt="Text Light" width="300"/> | <img src="images/readme/text_dark.png" alt="Text Dark" width="300"/> |
| `output`     | No visual: only the `stats` output                                     | No visual: only the `stats` output                                   |

## Inputs

Only `trailhead-username` is required. The
[configurator](https://nabondance.github.io/Trailhead-Stats/) sets the others
for you.

**Write the names exactly as below, with their hyphens:** `card-style`, not
`cardStyle` or `card_style`. An input with another name is ignored, and a
warning in the log of the run names it.

### Main inputs

| Input                | Description                                                                                                                  | Default                            |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `trailhead-username` | **Required.** Your username on Trailhead, the last part of the address of your public profile.                               |                                    |
| `display-type`       | What you get: `card`, `text` or `output` (only the [`stats` output](#outputs)).                                              | `card`                             |
| `display-file`       | The file to update.                                                                                                          | `README.md`                        |
| `file-format`        | The format of that file: `md` or `html`.                                                                                     | `md`                               |
| `card-path`          | The folder of the card images.                                                                                               | `images`                           |
| `locale`             | The format of numbers and dates, such as `en-US`, `de` or `pt-BR`. See [Locale](#locale).                                    |                                    |
| `commit`             | Commit and push the updated file. `false` updates it in the workspace only.                                                  | `true`                             |
| `commit-message`     | Message of the commit. `{file}` is replaced with the path of the file. See [Commit message](#commit-message).                | `Update Trailhead Stats in {file}` |
| `branch`             | Existing branch to commit to, instead of the checked out one. See [Writing to another branch](#writing-to-another-branch).   |                                    |
| `card-branch`        | Branch for the card images only, always one commit. See [Cards on their own branch](docs/card.md#cards-on-their-own-branch). |                                    |
| `token`              | Token used to push. Empty uses the `actions/checkout` credentials. Set a PAT for a protected branch.                         |                                    |

### Look of the card

These inputs change both cards, light and dark. [Card options](docs/card.md)
shows them with pictures.

| Input               | Description                                                                                                          | Default                             |
| ------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `card-layout`       | `full` or `compact`. See [Compact layout](docs/card.md#compact-layout).                                              | `full`                              |
| `card-style`        | `modern` or `classic`. See [Card style](docs/card.md#card-style).                                                    | `modern`                            |
| `card-background`   | `theme`, `transparent`, `topographic`, `mountains` or `night-sky`. See [Backgrounds](docs/card.md#backgrounds).      | `theme`                             |
| `dark-style`        | The colors of the dark card: `dimmed`, `dark` or `high-contrast`. See [Dark style](docs/card.md#dark-style).         | `dimmed`                            |
| `card-glow`         | A soft light behind the icons: `hidden` or `visible`. See [Icon glow](docs/card.md#icon-glow).                       | `hidden`                            |
| `show-counter`      | Counters in the header: `hidden`, `pill`, `stat` or `label`. See [Counters](docs/card.md#counters).                  | `hidden`                            |
| `show-counter-list` | The counters to show, in order. See [Counters](docs/card.md#counters).                                               | `badges,superbadges,certifications` |
| `card-format`       | The format of the images: `png` or `svg`. See [SVG card](docs/card.md#svg-card).                                     | `png`                               |
| `card-resolution`   | The pixel density of PNG images: `standard`, `high` or `xhigh`. See [Card resolution](docs/card.md#card-resolution). | `high`                              |
| `card-link`         | The page a click on the card opens: `none` or `profile`. See [Card link](docs/card.md#card-link).                    | `profile`                           |

### Content of the card

What each part shows. [Card options](docs/card.md) has the details, and the
[card examples](card-examples.md) have complete setups to copy. `show-mvp`,
`show-agentblazer`, `show-sfdx-hardis` and `show-next-rank` also add their line
to the `text` display.

| Input                            | Description                                                                                                                                       | Default   |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| `show-mvp`                       | The Salesforce MVP status: `hidden` or `visible`.                                                                                                 | `visible` |
| `show-agentblazer`               | The Agentblazer level: `hidden` or `visible`.                                                                                                     | `hidden`  |
| `show-sfdx-hardis`               | The sfdx-hardis training badge: `hidden` or `visible`.                                                                                            | `hidden`  |
| `show-next-rank`                 | The progress to the next rank: `hidden` or `visible`.                                                                                             | `hidden`  |
| `show-skill`                     | The skill bars: `hidden` or `visible`.                                                                                                            | `visible` |
| `show-skill-number`              | The max number of skills.                                                                                                                         | `5`       |
| `show-skill-theme`               | The colors of the bars: `default`, `olympic`, `halloween`, `winter`, `spring`, `summer` or `rank`. See [Skill colors](docs/card.md#skill-colors). | `default` |
| `show-skill-custom-color-high`   | Hexadecimal color of the highest skills. Set all three colors, in quotes.                                                                         |           |
| `show-skill-custom-color-medium` | Hexadecimal color of the medium skills.                                                                                                           |           |
| `show-skill-custom-color-low`    | Hexadecimal color of the lowest skills.                                                                                                           |           |
| `show-certification`             | The certifications: `hidden`, `icon`, `table`, `detail` or `number`.                                                                              | `detail`  |
| `show-certification-latest`      | The latest certification: `hidden` or `visible`.                                                                                                  | `visible` |
| `show-certification-limit`       | The max number of certifications to draw. Empty for no limit.                                                                                     |           |
| `show-certification-maintenance` | The certifications due for maintenance, with their date: `hidden` or `visible`. Needs `show-certification: detail`.                               | `hidden`  |
| `certification-expired`          | The expired certifications: `visible`, `dimmed` or `hidden`.                                                                                      | `visible` |
| `certification-retired`          | The retired certifications: `visible`, `dimmed` or `hidden`.                                                                                      | `visible` |
| `certification-sort`             | The order, by completion date: `default`, `newest` or `oldest`.                                                                                   | `default` |
| `show-badge`                     | The badges: `hidden`, `icon`, `table`, `detail` or `number`.                                                                                      | `hidden`  |
| `show-badge-latest`              | The latest badge: `hidden` or `visible`.                                                                                                          | `visible` |
| `show-badge-limit`               | The max number of badges to draw. `none` for no limit.                                                                                            | `11`      |
| `show-superbadge`                | The superbadges: `hidden`, `icon`, `table`, `detail` or `number`.                                                                                 | `icon`    |
| `show-superbadge-latest`         | The latest superbadge: `hidden` or `visible`.                                                                                                     | `visible` |
| `show-superbadge-limit`          | The max number of superbadges to draw. `none` for no limit.                                                                                       | `11`      |
| `show-event-badge`               | The event badges: `hidden`, `icon`, `table`, `detail` or `number`.                                                                                | `icon`    |
| `show-event-badge-latest`        | The latest event badge: `hidden` or `visible`.                                                                                                    | `visible` |
| `show-event-badge-limit`         | The max number of event badges to draw. `none` for no limit.                                                                                      | `11`      |
| `show-stamp`                     | The stamps: `hidden`, `icon`, `table`, `detail` or `number`.                                                                                      | `table`   |
| `show-stamp-latest`              | The latest stamp: `hidden` or `visible`.                                                                                                          | `visible` |
| `show-stamp-limit`               | The max number of stamps to draw. `none` for no limit.                                                                                            | `7`       |
| `show-stamp-group`               | `none` or `category`. See [Stamp categories](docs/card.md#stamp-categories).                                                                      | `none`    |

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
  The action never creates this branch and never force-pushes to it.
- To only move the card images, so that they do not pile up in your history, use
  [`card-branch`](docs/card.md#cards-on-their-own-branch).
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

## Versions

Use the tag of the major version, `v3`. It gets all the new features and fixes,
and breaking changes only come in a new major version:

`uses: nabondance/trailhead-stats@v3`

An exact version of the
[releases](https://github.com/nabondance/Trailhead-Stats/releases) works too,
but it never gets an update.

Coming from v2? Follow the [migration guide](docs/migration-v3.md).

`@main` is not supported. It can change at any time, and its build is only
updated at release time, so it may not match the code or this README.

## How it works

1. Reads the public Trailhead profile of the username.
1. Draws the text or the two cards, light and dark. The cards are rendered by
   the [Chrome of the runner](docs/card.md#card-browser).
1. Updates the file between the two tags.
1. Commits and pushes, only if something changed. If the branch moved during the
   run, the commit is made again on its new tip, and the local branch stays
   there for the next steps.

If Trailhead returns an error or incomplete data, the step fails and your file
stays as it was.

The date a badge was earned is not public on Trailhead, so no option can use it.

## Troubleshooting

The error message is in the log of the run, in the **Actions** tab. The
[list of error messages](docs/ai-setup.md#error-messages) gives the fix of each
one. The most common problems:

- **The card stopped updating:** GitHub turns off the daily run of a public
  repository after 60 days without activity. Open **Actions**, select **Update
  Trailhead Stats**, then **Enable workflow**.
- **The stats do not update:** check that `<!--TH_Stats:start-->` and
  `<!--TH_Stats:end-->` are in your `display-file`, on the branch that gets the
  commit.
- **An option does nothing:** check its name. It has hyphens, such as
  `card-style`, not `cardStyle`. The log of the run names the unknown inputs.
- **The stats are not yours, or the profile is not found:** check
  `trailhead-username`. It is the last part of the address of your profile, not
  your display name.
- **The profile is private:** make it public on Trailhead.
- **The push fails:**
  - **Permission denied (403):** grant `contents: write` to the job in your
    workflow.
  - **Protected branch:** the workflow token cannot push there. Set the `token`
    input to a PAT that can.
  - **Git LFS:** with the `token` input, the LFS upload hook does not run. Give
    the token to `actions/checkout` instead.
  - **SSH or other remote:** the `token` input only works with an HTTPS remote
    on your GitHub server. With SSH, remove it to push with the key.
  - **TLS verification disabled:** the `token` input is refused when git is
    configured with `http.sslVerify=false` or `GIT_SSL_NO_VERIFY`.
  - **Detached HEAD:** the workflow checked out a pull request or a tag. Run it
    on a branch (`schedule`, `push` or `workflow_dispatch`), or set
    `commit: false`.
  - **Must stay inside the repository:** `display-file` and `card-path` must
    point inside the checked-out repository. With `commit: false`, `card-path`
    can be any folder.

Still stuck?
[Open an issue](https://github.com/nabondance/Trailhead-Stats/issues) with the
error message and your workflow.

## Contributing

Contributions are welcome: see the [contributing guide](CONTRIBUTING.md).

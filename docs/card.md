# Card options

What the options of the card do, with pictures. The
[README](../README.md#inputs) lists every input with its values and its default.

**The quickest way to compare them is the
[configurator](https://nabondance.github.io/Trailhead-Stats/):** it draws the
card while you choose, then writes the workflow for you.

- What the card shows: [display modes](#display-modes),
  [rank and levels](#rank-and-levels), [certifications](#certifications),
  [icon limit](#icon-limit), [stamp categories](#stamp-categories),
  [counters](#counters)
- How it looks: [compact layout](#compact-layout), [card style](#card-style),
  [dark style](#dark-style), [backgrounds](#backgrounds),
  [icon glow](#icon-glow), [skill colors](#skill-colors)
- The image files: [resolution](#card-resolution), [SVG](#svg-card),
  [their own branch](#cards-on-their-own-branch)
- How it works: [card link](#card-link),
  [what is automatic](#what-is-automatic), [browser](#card-browser)

For complete setups to copy, see the [card examples](../card-examples.md).

## Display modes

The sections of the card (`show-certification`, `show-badge`, `show-superbadge`,
`show-event-badge` and `show-stamp`) are `hidden`, or drawn as `icon`, `table`,
`detail` or `number`. A single line or block, such as `show-badge-latest` or
`show-skill`, is `hidden` or `visible`:

| Value     | Example                                                                     |
| --------- | --------------------------------------------------------------------------- |
| `hidden`  | <img src="../images/readme/display_hidden.png" alt="hidden" width="300"/>   |
| `visible` | <img src="../images/readme/display_visible.png" alt="visible" width="300"/> |
| `icon`    | <img src="../images/readme/display_icon.png" alt="icon" width="300"/>       |
| `table`   | <img src="../images/readme/display_table.png" alt="table" width="300"/>     |
| `detail`  | <img src="../images/readme/display_detail.png" alt="detail" width="300"/>   |
| `number`  | <img src="../images/readme/display_number.png" alt="number" width="300"/>   |

`show-badge` and `show-badge-latest` are independent, and so are those of the
other sections: to remove the badges entirely, set both to `hidden`.

## Rank and levels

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

## Certifications

The certification options only change the card. The text display and the `stats`
output always cover every certification.

- A certification that is due for maintenance stays active until its due date,
  so the card shows it as `Active`. With
  `show-certification-maintenance: visible`, it shows
  `Maintenance due by March 3, 2027` instead. This needs
  `show-certification: detail`, the only display with a text per certification.
- `certification-expired` and `certification-retired` are `visible`, `dimmed` or
  `hidden`. `dimmed` shows the logo in grayscale (expired) or at 50% opacity
  (retired). `hidden` removes the certifications from the list, from its count
  and from the "Last Certification" line, which then shows the latest one left.
- `certification-sort: default` keeps the Trailhead order. With `newest` or
  `oldest`, certifications without a completion date come last.

## Icon limit

The card draws all your certifications, up to 11 badges, superbadges and event
badges, and up to 7 stamps. Each section has its own limit, a number or `none`:

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'card'
  show-badge: 'icon'
  show-badge-limit: '23'
  show-superbadge-limit: 'none'
```

- The first items are kept, in the order of the card. For the certifications,
  that is after `certification-expired`, `certification-retired` and
  `certification-sort`.
- A "+X" tile, in the shape of the icons, follows them for the other ones. It is
  a "+X" row with `detail` and `card-style: classic`. The title keeps the full
  count: "42 Badges" with 11 icons ends with "+31".
- With the tile, 11 icons fill one line with `icon`, and 7 with `table`.
- Before v3.9, there was no limit by default.
- With `show-stamp-group: category`, `show-stamp-limit` applies to each list.
- A PNG card above 16,384 px of height, about 340 items with `detail`, or 110
  with `card-style: classic`, is not drawn correctly. The log then has a
  warning: set a limit, or use `card-format: svg`.
- The limits have no effect on the `number` and `hidden` displays, the text
  display and the `stats` output.

## Stamp categories

With `show-stamp-group: category`, the card splits the stamps into up to four
lists, each with its own count, displayed as set by `show-stamp`:

1. **Agentforce FDE**: only the highest level.
2. **Implementation Ready**: only the latest year of each product.
3. **Event**: every event, in person or virtual.
4. **Other**: every other stamp.

A list without stamps is not displayed. The latest stamp, the text display and
the `stats` output still cover every stamp.

## Counters

Set `show-counter` to draw counters in the header of both cards. They replace
the line of badges, points and trails. `hidden` keeps that line.

| `show-counter` | Example                                                                           |
| -------------- | --------------------------------------------------------------------------------- |
| `pill`         | <img src="../images/readme/counter-pill.png" alt="Colored pills" width="500"/>    |
| `stat`         | <img src="../images/readme/counter-stat.png" alt="Large numbers" width="500"/>    |
| `label`        | <img src="../images/readme/counter-label.png" alt="Two-part labels" width="500"/> |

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

## Compact layout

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

| Input Name                                                                     | Effect on the compact card                         |
| ------------------------------------------------------------------------------ | -------------------------------------------------- |
| `dark-style`, `card-background`, `card-glow`, `card-format`, `card-resolution` | Same as on the full card.                          |
| `card-link`                                                                    | Same as on the full card.                          |
| `locale`                                                                       | Same as on the full card.                          |
| `card-style`                                                                   | Changes the type only.                             |
| `show-counter`, `show-counter-list`                                            | Counters replace the badges, points and trails.    |
| `show-skill`                                                                   | `hidden` removes the skills.                       |
| `show-skill-theme`, `show-skill-custom-color-*`                                | Same as on the full card.                          |
| `show-certification`                                                           | `hidden` removes the certifications.               |
| `certification-expired`, `certification-retired`, `certification-sort`         | Same as on the full card.                          |
| `show-certification-limit`                                                     | Max number of icons. `none` draws up to two lines. |

- Every other `show-*` input is ignored, `show-skill-number` included. Any value
  of `show-certification` other than `hidden` gives the icons.
- With `none`, up to 12 certifications are drawn. With more, the first 11 are
  followed by a "+X" tile. A limit above 11 can make the card taller.
- A block without data is not displayed.

## Card style

Both cards use the `modern` style by default. Set `card-style: classic` for the
look they had before v3.4:

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'card'
  card-style: 'classic'
```

| Style     | Light                                                                                            | Dark                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `modern`  | <img src="../images/readme/card-style-modern-light.png" alt="Modern card, light" width="400"/>   | <img src="../images/readme/card-style-modern-dark.png" alt="Modern card, dark" width="400"/>   |
| `classic` | <img src="../images/readme/card-style-classic-light.png" alt="Classic card, light" width="400"/> | <img src="../images/readme/card-style-classic-dark.png" alt="Classic card, dark" width="400"/> |

With `modern`:

- The header has the color of your Trailhead rank, your figures in columns, and
  the Agentblazer and sfdx-hardis medals on the right.
- The progress to the next rank fills the block that names it.
- "Latest achievements" shows each item with its icon, and certifications and
  stamps with their date. The `show-*-latest` inputs still pick the items. With
  an odd number of items, the first one is larger.
- Each skill bar has its own color, next to the one of your rank. Another
  [skill theme](#skill-colors), or your own colors, replace them.
- `detail` lists have two columns, with the status under the title and a dot in
  its color. The titles leave out "Salesforce Certified" and "Superbadge:".
- Section titles have no colon.
- On the compact card, only the type and the skill colors change.
- The font is [Figtree](https://github.com/erikdkennedy/figtree), embedded in
  the card under the [SIL Open Font License 1.1](../src/card/fonts/OFL.txt).

## Dark style

`dark-style` sets the colors of the dark card, like the dark themes of GitHub:

| Dark Style      | Example                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------- |
| `dimmed`        | <img src="../images/readme/theme-dark_dimmed.png" alt="dimmed" height="100"/>               |
| `dark`          | <img src="../images/readme/theme-dark_dark.png" alt="dark" height="100"/>                   |
| `high-contrast` | <img src="../images/readme/theme-dark_high-contrast.png" alt="high-contrast" height="100"/> |

## Backgrounds

### Transparent background

By default, each card has the background color of its theme. Set
`card-background: transparent` to remove it from both cards, so the page shows
through:

- Text, lines and skill bars keep the colors of the theme.
- The tint of the header and the "+X" tiles stay, and so do the blocks of the
  `detail` display with `card-style: classic`. On the dark card, those tiles and
  blocks are the only thing that `dark-style` still changes.
- Keep the two images that the action writes, one per GitHub theme: a
  transparent light card is not readable on a dark page, and the other way
  around.

### Generative backgrounds

Set `card-background` to `topographic`, `mountains` or `night-sky` to draw a
background from your profile. It is unique to your username, and it changes as
you earn more:

| Background    | Light                                                                                                          | Dark                                                                                                         |
| ------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `topographic` | <img src="../images/readme/background-topographic-light.png" alt="topographic background, light" width="300"/> | <img src="../images/readme/background-topographic-dark.png" alt="topographic background, dark" width="300"/> |
| `mountains`   | <img src="../images/readme/background-mountains-light.png" alt="mountains background, light" width="300"/>     | <img src="../images/readme/background-mountains-dark.png" alt="mountains background, dark" width="300"/>     |
| `night-sky`   | <img src="../images/readme/background-night-sky-light.png" alt="night sky background, light" width="300"/>     | <img src="../images/readme/background-night-sky-dark.png" alt="night sky background, dark" width="300"/>     |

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

## Icon glow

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

## Skill colors

`show-skill-theme` sets the colors of the skill bars:

| Skill Theme                  | Example                                                                                                                     |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `default` (`modern`)         | <img src="../images/readme/skill-theme-default-modern.png" alt="Skill Theme default, modern style" height="50" width="50"/> |
| `default` (`classic`, light) | <img src="../images/readme/skill-theme-default-light.png" alt="Skill Theme default" height="50" width="50"/>                |
| `default` (`classic`, dark)  | <img src="../images/readme/skill-theme-default-dark.png" alt="Skill Theme default" height="50" width="50"/>                 |
| `olympic`                    | <img src="../images/readme/skill-theme-olympic.png" alt="Skill Theme olympic" height="50" width="50"/>                      |
| `halloween`                  | <img src="../images/readme/skill-theme-halloween.png" alt="Skill Theme halloween" height="50" width="50"/>                  |
| `winter`                     | <img src="../images/readme/skill-theme-winter.png" alt="Skill Theme winter" height="50" width="50"/>                        |
| `spring`                     | <img src="../images/readme/skill-theme-spring.png" alt="Skill Theme spring" height="50" width="50"/>                        |
| `summer`                     | <img src="../images/readme/skill-theme-summer.png" alt="Skill Theme summer" height="50" width="50"/>                        |
| `rank`                       | <img src="../images/readme/skill-theme-rank.png" alt="Skill Theme rank" height="50" width="50"/>                            |

With `card-style: modern`, `default` gives one color per skill, from the one of
your Trailhead rank to its neighbors. With `classic`, it has the three colors of
the light or the dark theme.

`rank` derives the three colors from your Trailhead rank, for example blue for a
Ranger and magenta for an All Star Ranger (shown here). White text stays
readable on every one of them.

To use your own colors, set `show-skill-custom-color-high`,
`show-skill-custom-color-medium` and `show-skill-custom-color-low`. They replace
the theme only when all three are set. Quote each color: in YAML an unquoted `#`
starts a comment, which leaves the input empty.

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'card'
  show-skill-custom-color-high: '#032d60'
  show-skill-custom-color-medium: '#0b5cab'
  show-skill-custom-color-low: '#0176d3'
```

## Card resolution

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
  stays in the history of your repository, unless they are
  [on their own branch](#cards-on-their-own-branch). The `show-*-limit` inputs
  make the card lighter.
- `high` is enough for most screens. `standard` was the default before v3.4: it
  is lighter, but looks blurry on a high density screen.
- A very tall card gets a lower resolution, with a warning in the log: `high`
  stops at 6000 px of card height and `xhigh` at 4000 px.
- Above `standard`, the images are written as HTML tags with a width of 840 px,
  with `file-format: md` too.

## SVG card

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

## Cards on their own branch

Each version of a card stays in the history of your repository, nearly at full
size. Set `card-branch` to keep only the latest one: the images go to a branch
that always holds a single commit, replaced at each update.

```yaml
with:
  trailhead-username: 'your_trailhead_username'
  display-type: 'card'
  card-branch: 'trailhead-stats'
```

- The action creates the branch if needed. Your file stays on its own branch,
  the checked out one or [`branch`](../README.md#writing-to-another-branch), and
  links to the images.
- The links never change, so an update that only changes the images adds no
  commit there. GitHub can show the previous card for about 5 minutes.
- **Use a name for the cards only.** The action force-pushes this branch, so it
  refuses the default branch, the checked out one, and a branch that has a
  history or other files than cards.
- The images keep their `card-path` on the branch. Several cards can share it,
  each with its own `card-path`: run their steps in the same job, one after the
  other. An image that is no longer updated stays there: delete the branch to
  start again.
- The images are not written in the workspace of the job. With `commit: false`
  or without a card, the input has no effect.
- It needs `contents: write`, and is refused in `pull_request*` workflows.
- The history stops growing, but does not shrink. You can delete the images that
  are already on your main branch.

## Card link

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

## What is automatic

- The action always makes two cards, and GitHub shows the light or the dark one
  according to the theme of the visitor.
- A section without data is not displayed.
- An icon that does not load is requested again, twice. If it still fails, the
  card is drawn anyway, with a warning in the log.
- When most of the icons still fail, and at least two, the images are
  unavailable: the run fails and your last card stays. Run it again later.

Two cards in one repository need two different `card-path`, or they overwrite
each other. Each one also needs its own `display-file`.

## Card browser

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

# Card Examples

## Infinity

There are countless combinations of inputs. The
[configurator](https://nabondance.github.io/Trailhead-Stats/) shows the card
while you choose, and the inputs are explained in the
[card options](docs/card.md).

## Real world uses

Feel free to create a PR to add your personal example.

- [nabondance README.md](https://github.com/nabondance/nabondance/blob/master/README.md#--my-trailhead-stats)

## Examples

Below are some examples of inputs and their effect on the card. All examples
have the same data, the only difference is the inputs. Feel free to copy and
paste the inputs you like and customize them even further.

The pictures were made before v3.4, when `classic` was the default style, and
before v3.9, when every icon was drawn. To get the same look, add
`card-style: 'classic'`, and `'none'` for the limits, like
`show-superbadge-limit: 'none'`.

List of examples:

- [Default](#default)
- [Summary Only](#summary-only)
- [Focus on Certification](#focus-on-certification)
- [Numbers Lover](#numbers-lover)
- [Maxi Details](#maxi-details)
- [All over the table](#all-over-the-table)
- [Spooky](#spooky)
- [Up-to-date fan](#up-to-date-fan)

---

### Default

```yml
with:
  trailhead-username: th-username
  display-type: 'card'
```

| Card on Light Theme                                                    | Card on Dark Theme                                                     |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| <img src="images/examples/default-L.png" alt="default L" width="400"/> | <img src="images/examples/default-D.png" alt="default D" width="400"/> |

---

### Summary Only

```yml
with:
  trailhead-username: th-username
  display-type: 'card'
  show-skill: 'hidden'
  show-certification: 'hidden'
  show-badge: 'hidden'
  show-superbadge: 'hidden'
  show-event-badge: 'hidden'
  show-stamp: 'hidden'
  show-certification-latest: 'hidden'
  show-badge-latest: 'hidden'
  show-superbadge-latest: 'hidden'
  show-event-badge-latest: 'hidden'
  show-stamp-latest: 'hidden'
```

| Card on Light Theme                                                    | Card on Dark Theme                                                     |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| <img src="images/examples/summary-L.png" alt="summary L" width="400"/> | <img src="images/examples/summary-D.png" alt="summary D" width="400"/> |

---

### Focus on Certification

```yml
with:
  trailhead-username: th-username
  display-type: 'card'
  show-skill: 'hidden'
  show-certification: 'detail'
  show-badge: 'hidden'
  show-superbadge: 'hidden'
  show-event-badge: 'hidden'
  show-stamp: 'hidden'
  show-certification-latest: 'visible'
  show-badge-latest: 'hidden'
  show-superbadge-latest: 'hidden'
  show-event-badge-latest: 'hidden'
  show-stamp-latest: 'hidden'
```

| Card on Light Theme                                                  | Card on Dark Theme                                                   |
| -------------------------------------------------------------------- | -------------------------------------------------------------------- |
| <img src="images/examples/certif-L.png" alt="certif L" width="400"/> | <img src="images/examples/certif-D.png" alt="certif D" width="400"/> |

---

### Numbers Lover

```yml
with:
  trailhead-username: th-username
  display-type: 'card'
  show-skill-number: 10
  show-skill: 'visible'
  show-certification: 'number'
  show-badge: 'number'
  show-superbadge: 'number'
  show-event-badge: 'number'
  show-stamp: 'number'
  show-certification-latest: 'hidden'
  show-badge-latest: 'hidden'
  show-superbadge-latest: 'hidden'
  show-event-badge-latest: 'hidden'
  show-stamp-latest: 'hidden'
```

| Card on Light Theme                                                    | Card on Dark Theme                                                     |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| <img src="images/examples/numbers-L.png" alt="numbers L" width="400"/> | <img src="images/examples/numbers-D.png" alt="numbers D" width="400"/> |

---

### Maxi Details

```yml
with:
  trailhead-username: th-username
  display-type: 'card'
  show-skill: 'visible'
  show-certification: 'detail'
  show-badge: 'detail'
  show-superbadge: 'detail'
  show-event-badge: 'detail'
  show-stamp: 'detail'
  show-certification-latest: 'hidden'
  show-badge-latest: 'hidden'
  show-superbadge-latest: 'hidden'
  show-event-badge-latest: 'hidden'
  show-stamp-latest: 'hidden'
```

| Card on Light Theme                                                     | Card on Dark Theme                                                      |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| <img src="images/examples/details-L.png" alt="details L" height="400"/> | <img src="images/examples/details-D.png" alt="details D" height="400"/> |

---

### All over the table

```yml
with:
  trailhead-username: th-username
  display-type: 'card'
  dark-style: 'dark'
  show-skill-number: 3
  show-skill-theme: 'olympic'
  show-skill: 'visible'
  show-certification: 'detail'
  show-badge: 'icon'
  show-superbadge: 'icon'
  show-event-badge: 'icon'
  show-stamp: 'icon'
  show-certification-latest: 'hidden'
  show-badge-latest: 'hidden'
  show-superbadge-latest: 'hidden'
  show-event-badge-latest: 'hidden'
  show-stamp-latest: 'hidden'
```

| Card on Light Theme                                              | Card on Dark Theme                                               |
| ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| <img src="images/examples/aott-L.png" alt="aott L" width="400"/> | <img src="images/examples/aott-D.png" alt="aott D" width="400"/> |

---

### Spooky

```yml
with:
  trailhead-username: th-username
  display-type: 'card'
  dark-style: 'high-contrast'
  show-skill-number: 6
  show-skill-theme: 'halloween'
  show-skill: 'visible'
  show-certification: 'detail'
  show-badge: 'hidden'
  show-superbadge: 'icon'
  show-event-badge: 'hidden'
  show-stamp: 'icon'
  show-certification-latest: 'hidden'
  show-badge-latest: 'hidden'
  show-superbadge-latest: 'hidden'
  show-event-badge-latest: 'hidden'
  show-stamp-latest: 'hidden'
```

| Card on Light Theme                                                  | Card on Dark Theme                                                   |
| -------------------------------------------------------------------- | -------------------------------------------------------------------- |
| <img src="images/examples/spooky-L.png" alt="spooky L" width="400"/> | <img src="images/examples/spooky-D.png" alt="spooky D" width="400"/> |

---

### Up-to-date fan

```yml
with:
  trailhead-username: th-username
  display-type: 'card'
  show-skill-theme: 'winter'
  show-skill: 'visible'
  show-certification: 'detail'
  show-badge: 'hidden'
  show-superbadge: 'icon'
  show-event-badge: 'icon'
  show-stamp: 'icon'
  show-certification-latest: 'visible'
  show-badge-latest: 'visible'
  show-superbadge-latest: 'visible'
  show-event-badge-latest: 'visible'
  show-stamp-latest: 'visible'
```

| Card on Light Theme                                                      | Card on Dark Theme                                                       |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| <img src="images/examples/uptodate-L.png" alt="uptodate L" width="400"/> | <img src="images/examples/uptodate-D.png" alt="uptodate D" width="400"/> |

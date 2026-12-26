# Test: animated SVG cards

Temporary test branch, not a feature and never merged. It checks how a prototype of animated cards renders on GitHub.

Reload a page to replay `intro`. Each page follows your GitHub theme.

| Background | Static | `intro` (stops) | `loop` (keeps going) |
| --- | --- | --- | --- |
| `night-sky` | [open](pages/night-sky-none.md) | [open](pages/night-sky-intro.md) | [open](pages/night-sky-loop.md) |
| `topographic` | [open](pages/topographic-none.md) | [open](pages/topographic-intro.md) | [open](pages/topographic-loop.md) |
| `mountains` | [open](pages/mountains-none.md) | [open](pages/mountains-intro.md) | [open](pages/mountains-loop.md) |

## Reduced size, `loop`

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="cards/night-sky-dark-loop.svg">
  <img src="cards/night-sky-light-loop.svg" alt="Trailhead card, night-sky, loop" width="32%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="cards/topographic-dark-loop.svg">
  <img src="cards/topographic-light-loop.svg" alt="Trailhead card, topographic, loop" width="32%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="cards/mountains-dark-loop.svg">
  <img src="cards/mountains-light-loop.svg" alt="Trailhead card, mountains, loop" width="32%">
</picture>

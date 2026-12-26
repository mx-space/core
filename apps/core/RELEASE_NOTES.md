## TL;DR

AI cover generation gains four new style presets, every cover now stays clean behind the share card, and the admin shows a sample for each style.

## Highlights

Four new cover styles join Signal Geometry: Ink Field (a single sumi-e ink gesture on xuan paper), Light Study (a fall of light or shadow on a bare wall), Paper Relief (monochrome cut paper) and Mist Horizon (one small presence on a misty sea). Each compiles the article into its own recipe, so the writer model picks choices that fit the style instead of reusing Signal Geometry's axes.

Every generated cover also serves as the background of the article's share card, where the title sits over the lower part of the image. All presets now share one canvas rule: the lower 60% stays quiet, the subject sits in the upper right above the 40% line, and the base tone stays close to the card's paper colours. Titles of up to three lines no longer collide with the artwork.

In the admin, the cover drawer's style preset pills become a grid of cards with a sample cover for each style and a one-line description of the selected one, so you can see what a preset produces before generating.

## Changes

### Features
- Four new AI cover presets: Ink Field, Light Study, Paper Relief and Mist Horizon, with a shared share-card safe zone for all presets ([4488878](https://github.com/mx-space/core/commit/448887891d7e174c8dae190968c1c3c6bcb34e64))
- The admin cover drawer shows a sample image and description for each style preset ([f90a34c](https://github.com/mx-space/core/commit/f90a34cd23f39c7695a5e9d6fd442a7ae8aef00e))

### Other
- Dependency updates, including ws 8.23.4, typebox 1.4.12, nodemailer 10.6.7, marked 18.4.2 and the babel monorepo ([#3043](https://github.com/mx-space/core/pull/3043), [#3041](https://github.com/mx-space/core/pull/3041), [#3025](https://github.com/mx-space/core/pull/3025), [#3065](https://github.com/mx-space/core/pull/3065), [#3050](https://github.com/mx-space/core/pull/3050))

---

**Full Changelog**: https://github.com/mx-space/core/compare/v18.6.1...v18.6.2

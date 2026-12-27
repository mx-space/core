## TL;DR

The admin editor now previews posts in Yohaku's typography, AI model pickers can hide models older than three months, and list pages work on phones.

## Highlights

The write editor body now matches the public Yohaku site: its palette, fonts and type scale carry over to headings, quotes, code blocks, tables, alerts and checklists, and notes switch to the serif stack. What you see while writing is close to what readers will see, in light and dark mode alike.

Model pickers in AI settings and in the write agent gain a shared "last 3 months" toggle. The model list now reports each model's release date, taken from the provider's release field when it has one and from its listing date otherwise. Models without a date and the currently selected model always stay visible.

On phones, list pages no longer squeeze their tabs out of view. Tabs keep their full width and the filters and search move to a second row aligned with them, so readers, drafts, posts, analytics and the search index are usable again on a narrow screen. Analytics folds its record, refresh and clear actions into a more menu there.

## Changes

### Features

- The write editor body uses Yohaku's fonts, colours and type scale ([bb5e6fa](https://github.com/mx-space/core/commit/bb5e6fa684e4b985bd356def7499af4a3d425218))
- AI model pickers can show only models released in the last 3 months ([3e41124](https://github.com/mx-space/core/commit/3e411244467f5649ffc9f7610ee35bc0023f8ea6))

### Bug Fixes

- List page tab rows stay usable on narrow screens instead of hiding their tabs or clipping their controls ([edfb1d8](https://github.com/mx-space/core/commit/edfb1d8d63d14f54dcebaf32b59cb0f534e6bf7c))
- Topic icons show a placeholder while loading and fall back to the topic initial when the image fails ([90091cb](https://github.com/mx-space/core/commit/90091cbdcaa1a81d22d602d1d148b58f2b1fa6c5))

---

**Full Changelog**: https://github.com/mx-space/core/compare/v18.7.1...v18.8.0

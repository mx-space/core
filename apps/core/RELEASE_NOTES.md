## TL;DR

Fixes TTS voice discovery in the admin dashboard so voices load for a provider that has not been saved yet, and manually entered voice IDs are kept.

## Changes

- Admin AI settings now discover TTS voices using the provider fields currently being edited, instead of only reading the saved configuration, so a newly added provider (such as MOSS) lists its voices before saving ([#3104](https://github.com/mx-space/core/issues/3104))
- Manually entered voice IDs that are not in the discovered list are no longer cleared when the voice picker closes ([#3104](https://github.com/mx-space/core/issues/3104))

---

**Full Changelog**: https://github.com/mx-space/core/compare/v18.8.2...v18.8.3

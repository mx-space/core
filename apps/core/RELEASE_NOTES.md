## TL;DR

AI narration can now use a different voice for each language, while languages without one keep the global voice.

## Highlights

TTS settings gain a "Voice per language" list under the default voice. Pick a language, then choose a discovered voice or type a voice ID. When a post or its translation is narrated, the matching language's voice is used; any language you leave out keeps narrating with the global voice, so existing setups behave exactly as before.

Languages match by language and script rather than exact region, so a voice set for `zh` also covers `zh-SG`, while `zh-TW` stays separate from Simplified Chinese. The model and speed remain global. Narrations already generated keep their voice until you regenerate them with force.

## Changes

### Features
- Assign a TTS voice per language, falling back to the global voice for unlisted languages ([be5fde6](https://github.com/mx-space/core/commit/be5fde6d476a965f78001775046aecd045c76c29))

---

**Full Changelog**: https://github.com/mx-space/core/compare/v18.8.3...v18.8.4

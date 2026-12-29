## TL;DR

Adds a MOSS （模思智能） text-to-speech provider with language-aware synthesis, plus refreshed runtime dependencies and fixes.

## Highlights

MOSS text-to-speech is now available as an AI provider. Pick the MOSS （模思智能） preset in the admin AI settings and the voice picker loads the MOSS voice library; speech requests use the provider's `voice_id` and an MP3 response, defaulting to `moss-tts-2.0-pro-preview`.

Spoken language is locked for MOSS requests: every supported language (Chinese, Japanese, Cantonese, English, Korean and more) is sent as the full English name MOSS expects, so shared CJK characters are read with the right pronunciation instead of being misread in mixed-language content. MOSS configs are also excluded from the generic OpenAI-compatible speech matcher.

This release also refreshes the runtime dependency set — NestJS 12.7.6, Pi AI 1.12.0, haklex 0.77.0 with the Lexical editor stack, and workspace overrides — while the bundled admin moves to its own build version so the published asset version stays distinct.

## Changes

### Features

- Add the MOSS （模思智能） TTS provider preset with its voice list URL, a dedicated speech protocol adapter, and an English language-name strategy covering 19 languages ([#3100](https://github.com/mx-space/core/pull/3100))

### Bug Fixes

- Keep scheduled tasks on NestJS Schedule 12.0.5 ([#3089](https://github.com/mx-space/core/pull/3089))
- Keep the cache layer on NestJS Cache Manager 12.0.6 ([#3086](https://github.com/mx-space/core/pull/3086))

### Other

- Refresh runtime dependencies and workspace overrides (NestJS 12.7.6, Pi AI 1.12.0, haklex 0.77.0, Lexical 0.54.0, Vite 8.4.6, oxlint 1.100.0) ([eb15c91](https://github.com/mx-space/core/commit/eb15c9184439627ba6cca634c70c9e6b5d2073c9))

---

**Full Changelog**: https://github.com/mx-space/core/compare/v18.8.0...v18.8.1

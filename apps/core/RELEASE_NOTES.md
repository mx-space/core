## TL;DR

A draft's first publication now announces itself as new content exactly once, and the server starts noticeably faster.

## Changes

- Publishing a draft for the first time now emits `post.create` / `note.create` instead of `*.republish`, so Telegram and other webhook consumers see it as new content. The hidden staging copy created during publishing no longer emits any event, and a retried first publication is still treated (and labelled in admin) as a first publication. ([26525e4](https://github.com/mx-space/core/commit/26525e4260f97a533ac1d868fe84d78b9545f4bb))
- Bringing a previously published article back online (`*.republish`) no longer sends push notifications or newsletter mail again; search, live updates and webhooks still receive it. ([26525e4](https://github.com/mx-space/core/commit/26525e4260f97a533ac1d868fe84d78b9545f4bb))
- Faster startup for both development and production servers. ([75aea91](https://github.com/mx-space/core/commit/75aea9105c550a093fb8cf023add8c998312fe20))
- Rich editor packages updated to `@haklex/*` 0.73.1, adding timeline waterfall charts. ([02d2877](https://github.com/mx-space/core/commit/02d2877c6))

---

**Full Changelog**: https://github.com/mx-space/core/compare/v18.4.2...v18.4.3

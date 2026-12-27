## TL;DR

Scheduled notes now publish cleanly and reach readers, webhooks, push and email exactly when their public time arrives.

## Changes

- Publishing a note with a scheduled public time no longer fails with `e.toISOString is not a function` ([7049aa6](https://github.com/mx-space/core/commit/7049aa6a56e4be743fb78791cacec7500f3a7c62))
- A scheduled note is announced when its public time arrives rather than when you publish it. Webhooks no longer get the note before it is public, and WebSocket readers, Push Relay and email subscribers now hear about it at the scheduled time. Removing the scheduled time announces the note right away, and visitors get live updates again for notes that are already public ([29e5a9b](https://github.com/mx-space/core/commit/29e5a9b2e7870c1f868251dc19d7d82b6e7dbc18))
- Updated `@nestjs/event-emitter` to v12.0.4 ([#3088](https://github.com/mx-space/core/issues/3088))

## Upgrade Notes

Migration `0051_note_announced_at` adds a nullable `notes.announced_at` column and marks every note that is already visible as announced, so older notes are not announced again. It runs in the usual `mx-migrate` release step.

---

**Full Changelog**: https://github.com/mx-space/core/compare/v18.7.0...v18.7.1

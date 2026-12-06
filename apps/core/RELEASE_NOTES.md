## TL;DR

Cloudflare Email Sending with fallback mail providers, synchronous webhook test delivery, a reworked admin layout, and fixes for comments, restore and aggregate.

## Highlights

Mail can now go out through Cloudflare Email Sending, configured with an account ID and an encrypted API token. A new ordered list of fallback providers is tried in turn when the selected provider fails, before the queue retries, and validation checks that every provider in the chain is fully configured.

Webhook test deliveries now run synchronously. The admin shows whether the target accepted the event, its status code and an excerpt of the response, so a misconfigured endpoint is visible right away instead of only in the delivery log.

The admin dashboard has been reworked around a shared page header, tab row and row actions. Destructive actions ask for typed confirmation, batch actions offer undo, settings and editors warn before leaving with unsaved changes, and AI generation and tasks show progress in place with links back to their target.

## Changes

### Features
- Send mail through Cloudflare Email Sending, with an ordered chain of fallback providers ([874ba33](https://github.com/mx-space/core/commit/874ba331e7c9932500b95cb8d0262f878242ce5e))
- Webhook test delivery waits for the target and reports the outcome with a response excerpt ([52ca7ce](https://github.com/mx-space/core/commit/52ca7ce43dfcd647056847bcabfa9ba37b0aabec), [220364f](https://github.com/mx-space/core/commit/220364f0cc1bb7216295df44872214de3743cdf6))
- Task timelines show terminal states and link back to the article or resource they ran on ([e2437ac](https://github.com/mx-space/core/commit/e2437ac4061e79c49192d240219fb5eee43777e8))
- File details open directly by link, even when the file is not in the loaded list ([a872cb4](https://github.com/mx-space/core/commit/a872cb4ce28244b8afd6ba0b001f44cca7a01431))
- Admin: shared page header and tab rows, typed confirmation for rollback and redirects, undoable batch actions, unsaved-change guards, comment dwell-to-read and mark unread

### Bug Fixes
- Marking all comments as read no longer publishes comments held for review ([da5a412](https://github.com/mx-space/core/commit/da5a41220c987e388c8e6bbdc0333259b7a614b9))
- Select-all comment batch actions respect the current tab and author filters ([af31783](https://github.com/mx-space/core/commit/af317838248c21bb1bde3a267b776a0ca6735f35))
- Subscriber search runs on the server, and delete removes exactly the confirmed set ([ebdc0d8](https://github.com/mx-space/core/commit/ebdc0d8eebe1c8ae38e7448b6ac9be7c35b0356e))
- Images uploaded in reader comments stay attached instead of being swept as pending (#2855)
- Restoring a backup onto PostgreSQL 16 no longer fails on settings the server does not know (#2889)
- `/aggregate` keeps working when the site has no visible note (#2765)

### Other
- HTTP transport moved to a native Node adapter; responses vary on Origin and identified responses stay private (#2980)
- Performance pass on caching, batching and hot database queries, with new concurrent indexes, a global demo guard and comment ownership checks (#2993)

---

**Full Changelog**: https://github.com/mx-space/core/compare/v18.3.0...v18.4.0

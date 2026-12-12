## TL;DR

Patch release that keeps the server bootable when an older release writes back retired Turnstile keys, and logs why Turnstile rejects a token.

## Changes

- The server no longer refuses to start when a release older than v18.6.0 writes the retired `thirdPartyServiceIntegration.turnstile` keys back during a rolling deploy or a rollback ([76352b0](https://github.com/mx-space/core/commit/76352b0716c5ae4f76faf3353f335d7e0de77c3d))
- When Cloudflare rejects a human-verification token, the server now logs its error codes, so a wrong secret key is visible in the logs instead of silently blocking every guest ([76352b0](https://github.com/mx-space/core/commit/76352b0716c5ae4f76faf3353f335d7e0de77c3d))
- The admin settings detail view is wider and horizontally centered ([64904f0](https://github.com/mx-space/core/commit/64904f023a469ba5d79a10206813242f3125ac55))

---

**Full Changelog**: https://github.com/mx-space/core/compare/v18.6.0...v18.6.1

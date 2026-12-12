## TL;DR

Friend link applications and owner sign-in now resist scripted abuse, and public endpoints stop exposing the owner's login email.

## Highlights

Friend link applications now pass a chain of checks before they reach your review queue: an optional Cloudflare Turnstile challenge, a cap of 20 pending applications, per-IP limits of 3 per hour and 5 per day, a probe that the submitted site actually loads, a public https check on the avatar, and an optional AI review that reuses the comment review model. You receive at most one application email per hour.

Sign-in is now rate limited at 5 attempts per IP per minute, and the limit no longer depends on NODE_ENV. Counts live in Redis so every replica shares them, and the client IP comes from core's own trusted-proxy resolution instead of a raw forwarded header, so visitors behind a CDN are no longer lumped into one bucket.

The admin friends, says and recently lists gain checkbox selection with bulk actions; friend links can be approved, rejected (optionally without an email) or removed in bulk.

## Changes

### Features
- Friend link applications are screened by Turnstile (when configured), queue and per-IP limits, a site reachability probe, avatar URL validation and optional AI review ([b685008](https://github.com/mx-space/core/commit/b6850082b6e73bb5dc09ebfc66bf00d81506d94d))
- Bulk selection and bulk actions for friends, says and recently in the admin ([f020bf1](https://github.com/mx-space/core/commit/f020bf1ab9a8a2e8d8bc7e8f4e36dd1182116f3f))

### Bug Fixes
- Sign-in is rate limited per real client IP with Redis-backed counts ([8f95430](https://github.com/mx-space/core/commit/8f954309eaa18eb21187c053dd4b8e6f283c39d4))
- Anonymous `/owner` and `/aggregate` responses no longer include the login email or last login time ([06650ca](https://github.com/mx-space/core/commit/06650caeb8fa390394b03e4f892a67d6ea77dd3e))
- Public search returns at most 20 results per page ([e5be78a](https://github.com/mx-space/core/commit/e5be78a7510760bc5ef7c33266620bb230df8817))
- The Docker image now runs with `NODE_ENV=production` ([726c9eb](https://github.com/mx-space/core/commit/726c9ebed))

## Upgrade Notes

- Behind a CDN plus a reverse proxy, set `TRUST_PROXY` to the number of proxy hops (for example `2` for Cloudflare → Traefik) and make the proxy trust the CDN's forwarded headers; otherwise every visitor resolves to the CDN's IP and shares one sign-in and application limit.
- To require Turnstile on friend link applications, fill both the site key and secret key under Third-party integrations → Cloudflare Turnstile. The frontend must send `turnstileToken`; leave the keys empty until it does.

---

**Full Changelog**: https://github.com/mx-space/core/compare/v18.4.3...v18.5.0

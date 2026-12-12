## TL;DR

Human verification is now a standalone setting that can protect friend link applications and guest comments, each switched on separately.

## Breaking Changes

- **Friend link Turnstile keys**: the Cloudflare Turnstile keys under Third-party integrations are removed in favour of the new Protection › Human verification section, and `GET /links/audit` no longer returns `turnstile_site_key`. **Migration**: an app-data migration drops the old keys automatically on start; enter your site key and secret key again under Protection › Human verification and switch on the scenes you want.

## Highlights

Human verification moves out of the friend link code into its own Protection settings group. One provider, one site key and one encrypted secret key are shared, and each scene — friend link applications and guest comments for now — has its own switch. Everything ships off, so upgrading changes nothing until you turn it on.

Protected routes read the token from the `x-captcha-token` header. The owner and signed-in readers are never challenged. A request without a token gets `CAPTCHA_REQUIRED` together with the public site key, so a frontend holding a stale config can still show the widget; a rejected token gets `CAPTCHA_FAILED`. The `/aggregate` payload now carries the public captcha config for frontends.

## Changes

### Features

- Add the Human verification section under a new Protection settings group, with per-scene switches for friend link applications and guest comments ([c0dec8d](https://github.com/mx-space/core/commit/c0dec8d92a61f8eae258972dd189ff52e9ab9d7d))
- Verify Cloudflare Turnstile tokens on protected routes and expose the public captcha config in `/aggregate` ([6790027](https://github.com/mx-space/core/commit/6790027c47360a1c577cf4c7b21f29ad0043c12c), [c76b5fd](https://github.com/mx-space/core/commit/c76b5fdfd9ae1dd13dfa61bd15890f5a058bbee5))

## Upgrade Notes

Turn a scene on only after your frontend sends the `x-captcha-token` header (Yohaku with `@mx-space/api-client` 6.3.0 or later); otherwise visitors on that scene will be rejected.

---

**Full Changelog**: https://github.com/mx-space/core/compare/v18.5.0...v18.6.0

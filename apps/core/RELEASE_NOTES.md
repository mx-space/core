## TL;DR

Mix Space no longer bundles Chromium; browser-rendered link previews and friend-link checks now run on Cloudflare Browser Run.

## Breaking Changes

- **Open Graph browser mode**: the Docker image no longer ships Chromium or agent-browser, so `openGraph.fetchMode = "browser"` needs a Cloudflare account. **Migration**: in Settings → Third-party integrations → Cloudflare Browser Run, use "Open Cloudflare" to create a token with Browser Run - Edit, then paste the token and your account ID. Otherwise switch `fetchMode` back to `fetch`.

## Highlights

The server image drops Chromium, its fonts, the agent-browser CLI and the browser watchdog. It is smaller, starts node directly under tini, and no longer runs a headless browser beside the API. Pages that need JavaScript to render are now fetched through the Cloudflare Browser Run snapshot API, which returns the rendered HTML, the final URL and an optional screenshot.

Friend-link health checks try a plain HTTP request first and only fall back to Browser Run when HTTP fails and Browser Run is configured. Bot-challenge pages count as alive, unreachable sites are reported as the site's fault, and a Browser Run outage is named in the message instead of hiding the HTTP result.

Settings gains a Cloudflare Browser Run section with an account ID, an encrypted API token, and a button that opens the Cloudflare token form with the Browser Run Write permission already selected.

## Changes

### Features
- Render Open Graph previews in browser mode through Cloudflare Browser Run, with a 25-second minimum timeout, two concurrent requests and one retry on rate limiting ([ba8a0e6](https://github.com/mx-space/core/commit/ba8a0e64fd443cfa2b67e8a41ef09fe8c06b9cde))
- Check friend links over HTTP first, falling back to Browser Run for pages plain HTTP cannot load ([ba8a0e6](https://github.com/mx-space/core/commit/ba8a0e64fd443cfa2b67e8a41ef09fe8c06b9cde))
- Configure Cloudflare Browser Run credentials in the admin, with a one-click link to create the API token ([ba8a0e6](https://github.com/mx-space/core/commit/ba8a0e64fd443cfa2b67e8a41ef09fe8c06b9cde))

### Other
- Bump the bundled rich editor packages to @haklex 0.69.0 ([d709886](https://github.com/mx-space/core/commit/d709886a5))

## Upgrade Notes

Browser Run is billed by Cloudflare per browser time; the Workers Free plan has a small daily allowance. Leave `fetchMode` on `fetch` if you do not need JavaScript-rendered previews.

---

**Full Changelog**: https://github.com/mx-space/core/compare/v18.2.7...v18.3.0

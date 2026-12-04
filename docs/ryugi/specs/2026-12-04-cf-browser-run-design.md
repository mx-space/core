# 以 Cloudflare Browser Run 取代内置 agent-browser 与 Docker Chromium

删除镜像内 chromium、agent-browser CLI 与浏览器守护进程，OG browser 模式与友链健康检查改调 Cloudflare Browser Run REST `/snapshot`。

- Design: `.artideck/artifacts/document/cf-browser-run/doc.xml`
- Read: `adeck get --artifact document/cf-browser-run --detail --project-dir <repo-root>` (through the adeck:artifacts launcher)
- Boards: none
- Approved: 2026-12-04

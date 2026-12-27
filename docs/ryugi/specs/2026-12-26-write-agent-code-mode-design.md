# 写作 agent 改为 code mode

删掉 just-bash，写作 agent 只给模型 repl + poll，脚本在浏览器 Web Worker 的 quickjs-ng 中按块读写文档；目标是省 token，固定文字减少 2/3。

- Design: https://artideck.dev/a/XPvNIZVMEwwF2je5eAV0H
- Read: `adeck get https://artideck.dev/a/XPvNIZVMEwwF2je5eAV0H --detail` (through the adeck:artifacts launcher)
- Boards: none
- Date: 2026-12-26

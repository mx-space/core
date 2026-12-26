# Write agent eval: code

- Date: 2026-12-26T15:54:27.072Z
- Model: deepseek/deepseek-v4.1-flash
- Command: `EVAL_ARM=code pnpm -C apps/admin eval`
- Fixed text: 2978 chars (system 829, tools 2149)
- Passed: 10/10; model calls 40; prompt tokens 58296 (cache read 48256, 82.8%); output 5074

| task | result | model calls | tool calls | prompt tokens | cache read | output | note |
| --- | --- | --- | --- | --- | --- | --- | --- |
| typo | pass | 4 | 3 | 5217 | 4480 | 395 | typos fixed |
| add-paragraph | pass | 5 | 4 | 7485 | 6272 | 841 | added in place |
| ordered-list | pass | 4 | 3 | 5172 | 4480 | 314 | list converted |
| translate | pass | 5 | 4 | 7685 | 6528 | 876 | ids kept 5/5 |
| selection | pass | 3 | 2 | 3871 | 3200 | 431 | only the selection changed |
| headings | pass | 4 | 3 | 5223 | 4480 | 385 | headings demoted |
| excalidraw-label | pass | 4 | 3 | 8369 | 6016 | 753 | labels: 整体架构 |
| cite-article | pass | 4 | 3 | 5518 | 4608 | 480 | cited at the end |
| shared-summary | pass | 4 | 3 | 5041 | 4480 | 244 | summary first |
| meta-slug | pass | 3 | 2 | 4715 | 3712 | 355 | slug=migrating-from-mongodb-to-postgresql summary=73 body=true |

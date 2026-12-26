# Write agent eval: code

- Date: 2026-12-26T15:51:36.275Z
- Model: deepseek/deepseek-v4.1-flash
- Command: `EVAL_ARM=code pnpm -C apps/admin eval`
- Fixed text: 2978 chars (system 829, tools 2149)
- Passed: 10/10; model calls 54; prompt tokens 96521 (cache read 80768, 83.7%); output 7499

| task | result | model calls | tool calls | prompt tokens | cache read | output | note |
| --- | --- | --- | --- | --- | --- | --- | --- |
| typo | pass | 8 | 7 | 12796 | 11264 | 653 | typos fixed |
| add-paragraph | pass | 4 | 4 | 6345 | 5120 | 643 | added in place |
| ordered-list | pass | 5 | 4 | 7388 | 6144 | 479 | list converted |
| translate | pass | 8 | 7 | 15777 | 13568 | 1444 | ids kept 5/5 |
| selection | pass | 3 | 2 | 3827 | 3200 | 366 | only the selection changed |
| headings | pass | 8 | 7 | 15112 | 12800 | 1278 | headings demoted |
| excalidraw-label | pass | 7 | 7 | 19159 | 16640 | 928 | labels: 整体架构 |
| cite-article | pass | 4 | 3 | 5864 | 4864 | 639 | cited at the end |
| shared-summary | pass | 4 | 3 | 5476 | 3456 | 642 | summary first |
| meta-slug | pass | 3 | 2 | 4777 | 3712 | 427 | slug=migrating-blog-storage-from-mongodb-to-postgresql summary=69 body=true |

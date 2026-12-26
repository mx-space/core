# Write agent eval: code

- Date: 2026-12-26T15:57:36.114Z
- Model: deepseek/deepseek-v4.1-flash
- Command: `EVAL_ARM=code pnpm -C apps/admin eval`
- Fixed text: 2978 chars (system 829, tools 2149)
- Passed: 10/10; model calls 43; prompt tokens 68855 (cache read 57728, 83.8%); output 5412

| task | result | model calls | tool calls | prompt tokens | cache read | output | note |
| --- | --- | --- | --- | --- | --- | --- | --- |
| typo | pass | 4 | 3 | 5117 | 4480 | 367 | typos fixed |
| add-paragraph | pass | 5 | 4 | 7336 | 6272 | 644 | added in place |
| ordered-list | pass | 4 | 3 | 5272 | 4480 | 391 | list converted |
| translate | pass | 5 | 4 | 7889 | 6528 | 843 | ids kept 5/5 |
| selection | pass | 2 | 1 | 2479 | 2048 | 378 | only the selection changed |
| headings | pass | 4 | 3 | 5188 | 4480 | 321 | headings demoted |
| excalidraw-label | pass | 6 | 6 | 16447 | 13568 | 928 | labels: 整体架构 |
| cite-article | pass | 5 | 4 | 7347 | 6016 | 635 | cited at the end |
| shared-summary | pass | 4 | 3 | 5287 | 4480 | 479 | summary first |
| meta-slug | pass | 4 | 3 | 6493 | 5376 | 426 | slug=migrating-blog-storage-from-mongodb-to-postgresql summary=63 body=true |

# Write agent eval: bash

- Date: 2026-12-26T15:51:17.098Z
- Model: deepseek/deepseek-v4.1-flash
- Command: `EVAL_ARM=bash pnpm -C apps/admin eval`
- Fixed text: 9081 chars (system 6029, tools 3052)
- Passed: 10/10; model calls 45; prompt tokens 154255 (cache read 135296, 87.7%); output 5851

| task | result | model calls | tool calls | prompt tokens | cache read | output | note |
| --- | --- | --- | --- | --- | --- | --- | --- |
| typo | pass | 3 | 2 | 9392 | 5888 | 224 | typos fixed |
| add-paragraph | pass | 6 | 6 | 21194 | 19584 | 894 | added in place |
| ordered-list | pass | 4 | 4 | 12818 | 12032 | 296 | list converted |
| translate | pass | 3 | 3 | 9973 | 8832 | 579 | ids kept 5/5 |
| selection | pass | 4 | 3 | 12970 | 12032 | 506 | only the selection changed |
| headings | pass | 4 | 3 | 12904 | 12032 | 352 | headings demoted |
| excalidraw-label | pass | 4 | 4 | 16871 | 14080 | 528 | labels: 整体架构 |
| cite-article | pass | 7 | 7 | 24426 | 22656 | 889 | cited at the end |
| shared-summary | pass | 5 | 4 | 17555 | 12928 | 1165 | summary first |
| meta-slug | pass | 5 | 5 | 16152 | 15232 | 418 | slug=migrating-blog-storage-from-mongodb-to-postgresql summary=62 body=true |

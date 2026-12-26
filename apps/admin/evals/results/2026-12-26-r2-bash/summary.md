# Write agent eval: bash

- Date: 2026-12-26T15:55:38.022Z
- Model: deepseek/deepseek-v4.1-flash
- Command: `EVAL_ARM=bash pnpm -C apps/admin eval`
- Fixed text: 9081 chars (system 6029, tools 3052)
- Passed: 10/10; model calls 42; prompt tokens 143409 (cache read 131840, 91.9%); output 5423

| task | result | model calls | tool calls | prompt tokens | cache read | output | note |
| --- | --- | --- | --- | --- | --- | --- | --- |
| typo | pass | 5 | 4 | 16104 | 15104 | 427 | typos fixed |
| add-paragraph | pass | 5 | 5 | 16875 | 15360 | 964 | added in place |
| ordered-list | pass | 4 | 3 | 12611 | 12032 | 274 | list converted |
| translate | pass | 3 | 2 | 9872 | 8960 | 546 | ids kept 5/5 |
| selection | pass | 3 | 2 | 9568 | 8960 | 423 | only the selection changed |
| headings | pass | 4 | 3 | 13020 | 12032 | 365 | headings demoted |
| excalidraw-label | pass | 5 | 5 | 21840 | 19456 | 482 | labels: 整体架构 |
| cite-article | pass | 6 | 6 | 20856 | 19200 | 797 | cited at the end |
| shared-summary | pass | 3 | 3 | 9654 | 8704 | 658 | summary first |
| meta-slug | pass | 4 | 4 | 13009 | 12032 | 487 | slug=migrating-from-mongodb-to-postgresql summary=62 body=true |

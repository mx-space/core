# Write agent evals

Live evals for the write agent: ten editing tasks run through a small model loop that joins the system prompt, reconciles files and shapes tool results the way `AiAgentRunService` does, with the same client tools the editor gives the agent.

- `tasks.ts`: the tasks, each with a starting document and an automatic judge.
- `arms.ts`: how the agent reaches the document. Only `code` (repl and poll, QuickJS in process) remains; the `bash` baseline it replaced is recorded in `results/2026-12-26-r1-bash` and `r2-bash`.
- `harness.ts`: the loop; `suite.ts`: totals, `summary.md` and `raw.json`.
- `harness.test.ts`: offline checks with a scripted model (runs with the normal test suite).

## Running

```sh
EVAL_API_KEY=… pnpm -C apps/admin eval
```

- `EVAL_API_KEY` (or `DEEPSEEK_API_KEY`): required; the live test is skipped without it.
- Through Vercel AI Gateway: `EVAL_BASE_URL=https://ai-gateway.vercel.sh EVAL_MODEL=deepseek/deepseek-v4.1-flash`.
- `EVAL_MODEL` (default `deepseek-flash`), `EVAL_BASE_URL` (default `https://api.deepseek.com/anthropic`), `EVAL_PROVIDER_TYPE` (default `anthropic`), `EVAL_APPEND_V1=1` to append `/v1`.
- `EVAL_ARM`: which arm (default `code`); `EVAL_TASKS=typo,headings` runs a subset; `EVAL_NAME` names the results directory.

Results go to `results/<date>-<name>-<arm>/` with `summary.md` (date, model, command, fixed text size, per-task table) and `raw.json` (every tool call and reply). Compare runs on: tasks passed, model calls, prompt tokens (input + cache read + cache write), and uncached input. Cache-read share falls when the fixed prefix shrinks, so it is not a measure of efficiency on its own.

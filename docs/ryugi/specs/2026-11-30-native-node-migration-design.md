# Native Node HTTP migration

The core server uses `@nestjs/platform-node@12.6.3` instead of Fastify. Runtime
bootstrap and test applications share `createHttpAdapter()`, which creates a
fresh adapter for every application. The NestJS version remains unchanged.

## HTTP contracts

- Controller return values retain the existing success/error envelopes and
  snake_case wire format.
- Route metadata selects body limits and raw-body capture through the same
  native router match that selects the handler. Ordinary JSON retains its
  1 MiB limit; Companion, CRDT, review-state and signed webhook limits remain
  specific to their endpoints. Chunked overflow returns 413 before client EOF.
- Better Auth middleware owns its original request stream. The native bridge
  preserves the original URL and query string and clears the mounted base URL.
- CORS ordering, trusted proxy hops/CIDRs, the 72-second keep-alive timeout and
  disabled request timeout are preserved.
- The accepted routing change is native trailing-slash aliases. Aliases share
  parsing limits and authorization with their canonical route.
- Native wildcard arrays are normalized to the existing sandbox `params['*']`
  contract at the serialization boundary. Already-decoded file paths are not
  decoded a second time.
- Raw HTML, file and streaming handlers bypass shared JSON response caching.

## Upload ownership

Buffered upload routes use the native platform's `FileInterceptor`, including
request-dependent reader quotas. Direct file/video consumers use Busboy with
backpressure, inclusive size limits, single-file validation and cancellation.
The file stream finishes only after the complete multipart form is validated.

Local writes use `pipeline`, exclusive creation and failure cleanup. Stream
errors propagate to S3 multipart upload cancellation; partial local files are
removed without overwriting an existing file. SSE and NDJSON retain their
existing bytes and disconnect behavior. WebSockets continue using platform-ws.

## Verification

The local verification run used Node 26.12.1 and NestJS 12.6.3:

- Core: 440 test files and 3680 tests passed; 3 files and 11 tests skipped.
  The complete run used four workers and a 120-second test timeout. Shorter
  limits had intermittent timeouts in unmodified database migration tests;
  those tests also passed in isolation.
- CLI/Core E2E: 22 files and 87 tests passed, including both public function
  wildcard entrypoints.
- Focused transport/authentication/cache/socket contracts: 32 tests passed.
- Core/E2E typechecks, production bundle, response-envelope and schema
  checks, formatting and `git diff --check` passed. Lint had no errors and
  19 warnings.
- The production bundle ran against isolated PostgreSQL 17 and Redis 7.
  Real credential login, owner Cookie sessions, static admin resources,
  file upload/download, browser file listing and WebSocket ping ACK passed.
- Real sharp/ffmpeg processing passed for local and S3 image/video uploads:
  WebP conversion and resize, VP9 WebM conversion and resize, decoded output
  checks and byte-identical local raw uploads.
- An isolated RustFS instance accepted a byte-identical 10 MiB video upload.
  An 8 MiB part completed before client EOF; disconnect triggered a successful
  multipart abort, followed by `NoSuchUpload` from ListParts.

Real OAuth provider token exchange, production load testing and the skipped
conditional tests are outside this verification result. No database schema or
data migration is included.

[Captured verification report](https://artideck.dev/a/0Q6Kr19p4gmhBUyVoZgYZ)

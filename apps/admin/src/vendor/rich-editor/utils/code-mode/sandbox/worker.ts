/// <reference lib="webworker" />
import { serveCodeRunner } from './worker-protocol'

serveCodeRunner(self as unknown as Parameters<typeof serveCodeRunner>[0])

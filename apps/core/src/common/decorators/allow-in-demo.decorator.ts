import { SetMetadata } from '@nestjs/common'

export const ALLOW_IN_DEMO_METADATA = 'allow_in_demo'

/**
 * Opts a mutating HTTP route (or controller) out of {@link DemoGuard} when
 * `DEMO_MODE` is enabled (e.g. read-only preview POST routes).
 */
export const AllowInDemo = () => SetMetadata(ALLOW_IN_DEMO_METADATA, true)

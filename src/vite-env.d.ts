/// <reference types="vite/client" />

/** Build time (ISO, UTC) injected by vite.config.ts; shown as the deploy time. */
declare const __BUILD_TIME__: string
/** Short commit SHA of the build (GITHUB_SHA in CI, "local" otherwise). */
declare const __COMMIT_SHA__: string

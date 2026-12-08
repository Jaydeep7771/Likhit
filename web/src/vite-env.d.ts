/// <reference types="vite/client" />

/** Typed build-time configuration, injected by Vite from `VITE_*` env vars. */
interface ImportMetaEnv {
  /** Override the API base path. Defaults to `/api` (proxied in dev). */
  readonly VITE_API_BASE?: string;
  /** Dev-server proxy target for the Express backend. */
  readonly VITE_API_TARGET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

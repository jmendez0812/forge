/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase project URL; leave unset for a local-only build. */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase publishable (anon) key — safe in client code; row-level security protects the data. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

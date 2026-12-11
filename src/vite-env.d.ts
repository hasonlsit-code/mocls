/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_REQUIRE_MEMBER_PIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

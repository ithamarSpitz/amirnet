/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SHOW_PENDING_CONTENT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

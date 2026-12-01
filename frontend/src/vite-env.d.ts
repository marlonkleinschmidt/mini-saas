/// <reference types="vite/client" />

// Apenas variáveis públicas VITE_* (§9.3); nunca segredos.
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_SOCKET_PATH?: string;
  readonly VITE_APP_NAME?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

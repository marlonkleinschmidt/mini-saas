import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Proxy de dev, resolve.conditions, manualChunks e polling entram na Sprint 5 (§21.4, §26.9).
export default defineConfig({
  plugins: [react()],
});

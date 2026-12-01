import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig } from 'vite';

// Roda no Node (fora da regra de `process.env` do ESLint). Variáveis só de desenvolvimento:
// API_PROXY_TARGET (no compose, `http://api:3000`) e CHOKIDAR_USEPOLLING (Windows fora do WSL2).
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:3000';
const usePolling = process.env.CHOKIDAR_USEPOLLING === 'true';

// Sem `changeOrigin`: o Host original (localhost) é o que o host check da api permite (§11.6).
const proxy = {
  '/api': { target: apiTarget },
  '/admin/queues': { target: apiTarget },
  '/socket.io': { target: apiTarget, ws: true },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // Lê `packages/shared/src` direto (condição `development` do package.json do shared, §26.2).
    conditions: ['development', ...defaultClientConditions],
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy,
    watch: usePolling ? { usePolling: true, interval: 300 } : undefined,
  },
  preview: { port: 5173, proxy },
  build: {
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        // §21.4 — chunks separados de vendor (no Vite 8/Rolldown, `codeSplitting` substitui o
        // `manualChunks` deprecado).
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/,
            },
            { name: 'tanstack', test: /node_modules[\\/]@tanstack[\\/]/ },
            {
              name: 'socket',
              test: /node_modules[\\/](socket\.io-client|engine\.io-client|socket\.io-parser)[\\/]/,
            },
          ],
        },
      },
    },
  },
});

import {defineConfig} from 'vite';

// Preserve the browser-facing Host: the API checks Origin against this same origin.
const backend = {target: 'http://127.0.0.1:8800', changeOrigin: false};

export default defineConfig({
  server: {
    proxy: {'/api': backend, '/play115': backend},
    allowedHosts: ['localhost', '127.0.0.1'],
  },
  build: {
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (!normalized.includes('/node_modules/')) return undefined;
          if (normalized.includes('/node_modules/@tanstack/')) return 'vendor-query';
          if (normalized.includes('/node_modules/lucide-react/')) return 'vendor-icons';
          if (
            normalized.includes('/node_modules/react/') ||
            normalized.includes('/node_modules/react-dom/') ||
            normalized.includes('/node_modules/scheduler/') ||
            normalized.includes('/node_modules/react-router')
          ) {
            return 'vendor-react';
          }
          return 'vendor';
        },
      },
    },
  },
});

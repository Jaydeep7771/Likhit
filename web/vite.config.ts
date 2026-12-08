import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * The dev server proxies /api to the Express backend, so the browser only ever
 * talks to one origin. That keeps CORS out of the development loop and means
 * the SSE stream is not a cross-origin request.
 */
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_API_TARGET ?? 'http://localhost:5174',
        changeOrigin: true,
        // Streaming responses must not be buffered by the proxy.
        ws: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        // Split the two heaviest dependency groups so a UI change does not
        // invalidate the vendor bundle in users' caches.
        manualChunks: {
          mui: ['@mui/material', '@mui/icons-material'],
          react: ['react', 'react-dom'],
        },
      },
    },
  },
});

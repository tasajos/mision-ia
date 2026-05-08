import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    // Proxy para que el frontend no tenga que conocer la URL del backend en dev
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
});

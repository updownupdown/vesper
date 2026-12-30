import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/vesper/',
  plugins: [react()],
  server: {
    host: true,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});

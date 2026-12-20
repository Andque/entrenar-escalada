import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('src/data/generated/')) return 'atlas-catalog-data';
          if (id.includes('node_modules')) return 'vendor';
        },
      },
    },
  },
});

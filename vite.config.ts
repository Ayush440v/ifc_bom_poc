import { defineConfig } from 'vite';

export default defineConfig({
  server: { 
    port: 5173,
    fs: {
      allow: ['..']
    }
  },
  define: {
    global: 'globalThis',
  },
  optimizeDeps: {
    include: ['three', 'web-ifc']
  }
});

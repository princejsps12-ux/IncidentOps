import { defineConfig } from 'vite'
export default defineConfig({
  oxc: { jsx: { runtime: 'automatic' } },
  server: {
    host: 'localhost',
    port: 5173,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:3000' },
  },
})

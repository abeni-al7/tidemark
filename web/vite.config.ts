import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Everything runs in the browser; the share server is the only backend. In
// development it runs on 8793 and Vite proxies /api to it; the hosted build
// calls it on Render (VITE_TIDEMARK_API).
export default defineConfig({
  plugins: [react()],
  // The core package lives beside web; watch it too so edits reload.
  server: { watch: { ignored: ['!**/core/src/**'] }, fs: { allow: ['..'] }, proxy: { '/api': { target: 'http://127.0.0.1:8793', changeOrigin: true } } },
  worker: { format: 'es' },
  build: { outDir: 'dist', emptyOutDir: true, sourcemap: false },
  test: { environment: 'node', include: ['test/**/*.test.ts'] },
})

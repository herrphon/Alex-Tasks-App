import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react(), {
    name: 'development-csp',
    transformIndexHtml(html, context) {
      // React's development refresh preamble is inline. Production retains the strict CSP.
      return context.server ? html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '') : html
    },
  }],
  base: './',
  build: { sourcemap: false },
  server: { strictPort: true, port: 5173 },
})

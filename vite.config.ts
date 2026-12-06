import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./app', import.meta.url)) } },
  plugins: [tailwindcss(), react(), {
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

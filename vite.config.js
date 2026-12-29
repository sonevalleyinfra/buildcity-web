import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { loadEnv } from 'vite'
import { readFileSync } from 'node:fs'
import { resolveTarget, assertOverrides } from './scripts/bc-target.mjs'

// The rules Vercel sends to browsers, so that the browser tests run under them. The partner app shows the site inside
// Android, which may add a script of its own to the page: it gets the shorter list (vercel.json, "wv").
const contentRules = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'))
  .headers.find((rule) => rule.missing)
  .headers[0]

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const target = resolveTarget(process.env, mode)
  const fileEnv = loadEnv(mode, process.cwd(), 'VITE_')
  assertOverrides(target, {
    VITE_API_URL: process.env.VITE_API_URL ?? fileEnv.VITE_API_URL,
    VITE_BACKEND_DIRECT_URL: process.env.VITE_BACKEND_DIRECT_URL ?? fileEnv.VITE_BACKEND_DIRECT_URL,
  })
  const backendTarget =
    process.env.VITE_BACKEND_URL ||
    fileEnv.VITE_BACKEND_URL ||
    fileEnv.VITE_API_URL ||
    'http://localhost:5000'

  return {
  define: { __BC_TARGET__: JSON.stringify(target) },
  plugins: [react(), tailwindcss()],
  preview: { headers: { [contentRules.key]: contentRules.value.replace('connect-src', `connect-src ${new URL(backendTarget).origin}`) } },
  server: {
    host: true,
    proxy: {
      '/api': {
        target: backendTarget,
        changeOrigin: true,
        secure: false,
      },
    },
  },
}
})

import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import dotenv from 'dotenv'
import fs from 'node:fs'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
const PORT =
  process.env.PORT || (fs.existsSync('.env') && dotenv.parse(fs.readFileSync('.env')).PORT)
export default defineConfig({
  plugins: [react(), tailwind()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return
          if (/\/(react|react-dom|react-router-dom|react-router|scheduler)\//.test(id))
            return 'react'
          if (/\/(framer-motion|motion-dom|motion-utils)\//.test(id)) return 'motion'
          if (/\/(zod|axios|lucide-react|react-hook-form)\//.test(id)) return 'forms'
          if (/\/(d3-[a-z-]+|victory-vendor|es-toolkit|lodash|immer|@reduxjs)\//.test(id))
            return 'graphics'
        },
      },
    },
  },
  server: {
    fs: {
      allow: [
        fileURLToPath(new URL('.', import.meta.url)),
        fileURLToPath(new URL('../node_modules', import.meta.url)),
      ],
    },
    port: 5173,
    strictPort: true,
    proxy: { '/api': `http://127.0.0.1:${PORT || 4100}` },
  },
})

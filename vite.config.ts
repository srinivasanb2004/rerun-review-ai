import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import model from './model.json' with { type: 'json' }

const directory = join('public', 'models', model.id)
const marker = join(directory, 'revision.txt')
const localModel =
  existsSync(marker) &&
  readFileSync(marker, 'utf8') === model.revision &&
  model.files.every((file) => existsSync(join(directory, file)))

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: './',
  define: { 'import.meta.env.RR_LOCAL_MODEL': JSON.stringify(localModel) },
  // Discover the optional worker dependency at startup to avoid reloading an active review.
  optimizeDeps: { include: ['@huggingface/transformers'] },
  worker: { format: 'es' as const },
  build: {
    copyPublicDir: mode !== 'portable',
    outDir: mode === 'portable' ? 'portable' : 'dist',
    cssCodeSplit: false,
  },
  test: { environment: 'jsdom', include: ['tests/unit/**/*.test.ts'] },
}))

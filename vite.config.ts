import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: './',
  // Discover the optional worker dependency at startup to avoid reloading an active review.
  optimizeDeps: { include: ['@huggingface/transformers'] },
  worker: { format: 'es' as const },
  build: { outDir: mode === 'portable' ? 'portable' : 'dist', cssCodeSplit: false },
  test: { environment: 'jsdom', include: ['tests/unit/**/*.test.ts'] },
}))
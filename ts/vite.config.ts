import { resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const root = fileURLToPath(new URL('.', import.meta.url))
const target = process.env.BUILD_TARGET ?? 'cloudflare'

const entries: Record<string, { entry: string; fileName: string; external: (string | RegExp)[] }> =
  {
    cloudflare: {
      entry: resolve(root, 'platforms/cloudflare/index.ts'),
      fileName: 'cloudflare/index.js',
      external: [],
    },
    lambda: {
      entry: resolve(root, 'platforms/aws-lambda/index.ts'),
      fileName: 'aws-lambda/index.mjs',
      external: [/^node:/],
    },
  }

const current = entries[target]
if (!current) throw new Error(`unknown BUILD_TARGET: ${target}`)

export default defineConfig({
  build: {
    target: 'es2024',
    outDir: 'dist',
    emptyOutDir: target === 'cloudflare',
    minify: false,
    lib: {
      entry: current.entry,
      fileName: () => current.fileName,
      formats: ['es'],
    },
    rolldownOptions: {
      external: current.external,
      output: {
        codeSplitting: false,
      },
    },
  },
})

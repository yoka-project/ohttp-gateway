import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    target: 'es2024',
    outDir: 'dist/aws-lambda',
    minify: false,
    lib: {
      entry: 'platforms/aws-lambda/index.ts',
      fileName: () => 'index.mjs',
      formats: ['es'],
    },
    rolldownOptions: {
      external: [/^node:/],
      output: {
        codeSplitting: false,
      },
    },
  },
})

import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './', // works from any folder, including a GitHub Pages project address
  build: {
    rollupOptions: { input: ['index.html', 'recorder.html'] },
  },
  test: {
    css: true, // the style tests read the real file
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.test.ts'],
  },
})

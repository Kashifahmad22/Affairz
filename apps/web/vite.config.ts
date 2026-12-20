import { defineConfig } from 'vitest/config'; import react from '@vitejs/plugin-react';
import { fontPreload } from './vite/fontPreload';
export default defineConfig({
  plugins: [react(), fontPreload()],
  test: {
    // Existing tests are pure functions and run in Node. Component tests are named *.dom.test.tsx and get a browser-like DOM.
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'vite/**/*.test.ts'],
    environmentMatchGlobs: [['src/**/*.dom.test.{ts,tsx}', 'happy-dom']],
    setupFiles: ['src/test/setup.ts'],
  },
});

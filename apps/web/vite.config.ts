import { defineConfig } from 'vitest/config'; import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  test: {
    // Existing tests are pure functions and run in Node. Component tests are named *.dom.test.tsx and get a browser-like DOM.
    environment: 'node',
    environmentMatchGlobs: [['src/**/*.dom.test.{ts,tsx}', 'happy-dom']],
    setupFiles: ['src/test/setup.ts'],
  },
});

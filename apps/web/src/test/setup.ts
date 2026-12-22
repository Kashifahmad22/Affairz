// Runs before every test file. Only touches the DOM when one exists (component tests), so the Node tests are unaffected.
import { afterEach } from 'vitest';

if (typeof document !== 'undefined') {
  const { cleanup } = await import('@testing-library/react');
  afterEach(() => { cleanup(); document.body.innerHTML = ''; });
}

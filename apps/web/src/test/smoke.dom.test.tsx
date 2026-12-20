import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

function Counter() { const [n, setN] = useState(0); return <button type="button" onClick={() => setN(n + 1)}>Clicked {n}</button>; }

describe('DOM test environment', () => {
  it('renders a component, finds it by role and handles a real click', async () => {
    render(<Counter />);
    await userEvent.click(screen.getByRole('button', { name: 'Clicked 0' }));
    expect(screen.getByRole('button', { name: 'Clicked 1' })).toBeTruthy();
  });
  it('cleans up between tests', () => { expect(document.body.textContent).toBe(''); });
});

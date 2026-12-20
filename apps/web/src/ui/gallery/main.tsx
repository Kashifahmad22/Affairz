import React from 'react';
import ReactDOM from 'react-dom/client';
import '../../index.css';
import { setChoice, startTheme } from '../../lib/theme';
import { Gallery } from './Gallery';

const root = document.getElementById('root')!;
if (!import.meta.env.DEV) {
  root.textContent = 'The component gallery is available in development only.';
} else {
  startTheme();
  const requested = new URLSearchParams(location.search).get('theme'); // ?theme=dark for screenshots and tests
  if (requested === 'dark' || requested === 'light') setChoice(requested);
  ReactDOM.createRoot(root).render(<React.StrictMode><Gallery /></React.StrictMode>);
}

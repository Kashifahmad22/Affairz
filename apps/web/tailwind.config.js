/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { ink: '#0f1530', paper: '#f3f4f9', pen: '#2338c8', mark: '#ffd93d', line: '#dcdfec', ok: '#0e8a5f', bad: '#c93a2e' },
      fontFamily: { sans: ['Hind', 'system-ui', 'sans-serif'], display: ['"Bricolage Grotesque"', 'Hind', 'system-ui', 'sans-serif'] },
      borderRadius: { card: '14px' },
    },
  },
  plugins: [],
};

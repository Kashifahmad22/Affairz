/** @type {import('tailwindcss').Config} */
// Colours are CSS variables (space-separated RGB) so one class works in both light and dark.
// The values live in src/styles/tokens.css.
const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: v('ink'), paper: v('paper'), pen: v('pen'), mark: v('mark'), line: v('line'), ok: v('ok'), bad: v('bad'),
        // Semantic additions (A2). Layers and rules: docs/DESIGN_SYSTEM.md
        muted: v('muted'), faint: v('faint'), 'pen-hover': v('pen-hover'), warn: v('warn'), 'warn-soft': v('warn-soft'), chip: v('chip'), overlay: v('overlay'), 'on-hero': v('on-hero'), 'on-mark': v('on-mark'),
        surface: v('surface'), raised: v('raised'), edge: v('edge'), 'mark-soft': v('mark-soft'), 'ok-soft': v('ok-soft'), 'bad-soft': v('bad-soft'), 'pen-soft': v('pen-soft'),
        heat: { 0: v('heat-0'), 1: v('heat-1'), 2: v('heat-2'), 3: v('heat-3'), 4: v('heat-4') }, hero: v('hero'), 'on-accent': v('on-accent'), 'on-ink': v('on-ink'),
        slate: { 50: v('slate-50'), 100: v('slate-100'), 300: v('slate-300'), 400: v('slate-400'), 500: v('slate-500'), 600: v('slate-600'), 700: v('slate-700') },
        red: { 50: v('red-50'), 100: v('red-100'), 200: v('red-200'), 700: v('red-700') },
        amber: { 50: v('amber-50'), 100: v('amber-100'), 300: v('amber-300'), 800: v('amber-800'), 900: v('amber-900') },
        green: { 50: v('green-50'), 600: v('green-600'), 800: v('green-800') },
        emerald: { 50: v('emerald-50'), 800: v('emerald-800') },
      },
      fontFamily: { sans: ['"Source Sans 3"', '"Source Sans 3 Fallback"', 'Hind', 'system-ui', 'sans-serif'], display: ['"Bricolage Grotesque"', '"Bricolage Grotesque Fallback"', '"Source Sans 3"', 'Hind', 'system-ui', 'sans-serif'] },
      borderRadius: { card: '14px', control: '8px' },
      boxShadow: { card: '0 1px 2px rgb(var(--shadow) / .05), 0 1px 1px rgb(var(--shadow) / .03)', lift: '0 10px 24px -10px rgb(var(--shadow) / .22), 0 2px 4px rgb(var(--shadow) / .06)' },
    },
  },
  plugins: [],
};

import { useEffect, useState } from 'react';
import { contrast, type Rgb } from '../../styles/wcag';
import { useThemeChoice } from '../../lib/theme';

const read = (name: string): Rgb => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(`--c-${name}`).trim().split(/\s+/).map(Number);
  return [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0];
};

const GROUPS: { title: string; names: string[] }[] = [
  { title: 'Surfaces', names: ['paper', 'surface', 'raised', 'chip', 'hero'] },
  { title: 'Text', names: ['ink', 'muted', 'faint', 'on-accent', 'on-hero', 'on-mark'] },
  { title: 'Borders', names: ['line', 'edge'] },
  { title: 'Accent', names: ['pen', 'pen-hover', 'pen-soft', 'mark', 'mark-soft'] },
  { title: 'Status', names: ['ok', 'ok-soft', 'bad', 'bad-soft', 'warn', 'warn-soft'] },
  { title: 'Activity', names: ['heat-0', 'heat-1', 'heat-2', 'heat-3', 'heat-4'] },
];

const PAIRS: [fg: string, bg: string, need: number, what: string][] = [
  ['ink', 'surface', 4.5, 'Body text on a card'], ['muted', 'surface', 4.5, 'Secondary text on a card'], ['faint', 'paper', 4.5, 'Hint text on the page'],
  ['pen', 'surface', 4.5, 'Link text'], ['on-accent', 'pen', 4.5, 'Primary button label'], ['ok', 'ok-soft', 4.5, 'Success badge'],
  ['bad', 'bad-soft', 4.5, 'Danger badge'], ['warn', 'warn-soft', 4.5, 'Warning badge'], ['on-mark', 'mark', 4.5, 'Text on the highlighter'],
  ['edge', 'surface', 3, 'Control border'], ['pen', 'paper', 3, 'Focus ring on the page'],
];

/** Swatches and contrast ratios, read from the live CSS variables, so what you see is what the theme actually resolves to. */
export function Colours() {
  const [theme] = useThemeChoice();
  const [, tick] = useState(0);
  useEffect(() => { tick((n) => n + 1); }, [theme]);
  return <div className="space-y-8">
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      {GROUPS.map((group) => <div key={group.title} className="space-y-2">
        <h3>{group.title}</h3>
        <ul className="space-y-1.5">{group.names.map((name) => <li key={name} className="flex items-center gap-3 text-sm">
          <span aria-hidden="true" className="h-8 w-8 flex-none rounded-control border border-line" style={{ background: `rgb(var(--c-${name}))` }} />
          <code className="text-ink">--c-{name}</code><span className="ml-auto tabular-nums text-faint">{read(name).join(' ')}</span>
        </li>)}</ul>
      </div>)}
    </div>
    <div role="region" aria-label="Contrast ratios" tabIndex={0} className="overflow-x-auto rounded-card border border-line bg-surface">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <caption className="sr-only">Contrast ratios in the {theme} theme</caption>
        <thead className="bg-chip text-ink"><tr><th scope="col" className="p-3">Pair</th><th scope="col" className="p-3">Sample</th><th scope="col" className="p-3">Ratio</th><th scope="col" className="p-3">Needs</th><th scope="col" className="p-3">Result</th></tr></thead>
        <tbody>{PAIRS.map(([fg, bg, need, what]) => { const ratio = contrast(read(fg), read(bg)); const pass = ratio >= need; return <tr key={`${fg}-${bg}`} className="border-t border-line">
          <th scope="row" className="p-3 font-medium text-ink">{what}<span className="block font-normal text-faint">{fg} on {bg}</span></th>
          <td className="p-3">{need >= 4.5
            ? <span className="inline-block rounded-control px-3 py-1 font-semibold" style={{ color: `rgb(var(--c-${fg}))`, background: `rgb(var(--c-${bg}))`, border: '1px solid rgb(var(--c-line))' }}>Aa 123</span>
            : <span className="inline-block rounded-control px-3 py-1 font-semibold text-ink" style={{ background: `rgb(var(--c-${bg}))`, border: `2px solid rgb(var(--c-${fg}))` }}>Border</span>}</td>
          <td className="p-3 tabular-nums">{ratio.toFixed(2)}:1</td><td className="p-3 tabular-nums">{need}:1</td>
          <td className={`p-3 font-semibold ${pass ? 'text-ok' : 'text-bad'}`}>{pass ? 'Pass' : 'Fail'}</td></tr>; })}</tbody>
      </table>
    </div>
  </div>;
}

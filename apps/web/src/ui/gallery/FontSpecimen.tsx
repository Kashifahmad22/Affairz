/**
 * Body-font comparison for the English UI. Same content in each column; only the family changes.
 * Hindi is deliberately included: admin fields still hold Hindi, so every candidate falls back to Hind for Devanagari.
 */
const CANDIDATES = [
  { id: 'hind', name: 'Hind', note: 'Current body font', family: "'Hind', system-ui, sans-serif" },
  { id: 'inter', name: 'Inter', note: 'Candidate A', family: "'Inter Variable', 'Hind', system-ui, sans-serif" },
  { id: 'source', name: 'Source Sans 3', note: 'Candidate B', family: "'Source Sans 3 Variable', 'Hind', system-ui, sans-serif" },
] as const;

const READING = 'Article 21 of the Constitution protects life and personal liberty. Over time the Supreme Court has read into it the right to livelihood, a clean environment and speedy trial, so questions on it often connect a recent judgment with the constitutional text.';
const STATEMENTS = ['The right to privacy is part of Article 21.', 'Article 21 can be suspended during a National Emergency under Article 359 in all cases.', 'The right to livelihood has been read into Article 21 by the Supreme Court.'];
const ROWS: [string, string, string][] = [['PYQ marks', '+14.67', '2026-12-20'], ['Negative marking', '−0.33', '1/3 of marks'], ['Fee', '₹ 1,23,456.50', '78%']];

export function FontSpecimen() {
  return <div className="grid gap-5 lg:grid-cols-3">
    {CANDIDATES.map((c) => <article key={c.id} aria-labelledby={`font-${c.id}`} className="space-y-6 rounded-card border border-line bg-surface p-5" style={{ fontFamily: c.family }}>
      <header className="border-b border-line pb-3">
        <h3 id={`font-${c.id}`} className="text-2xl">{c.name}</h3>
        <p className="text-sm text-faint">{c.note}</p>
      </header>

      <div className="space-y-1"><p className="text-sm text-faint">Weights 400 · 500 · 600 · 700</p>
        <p className="text-[17px]"><span style={{ fontWeight: 400 }}>Regular </span><span style={{ fontWeight: 500 }}>Medium </span><span style={{ fontWeight: 600 }}>Semibold </span><span style={{ fontWeight: 700 }}>Bold</span></p></div>

      <div><p className="mb-1 text-sm text-faint">Reading, 18px / 1.65</p><p style={{ fontSize: 18, lineHeight: 1.65 }}>{READING}</p></div>

      <div><p className="mb-1 text-sm text-faint">Question, 17px</p>
        <p className="font-medium" style={{ fontSize: 17 }}>Consider the following statements about Article 21:</p>
        <ol className="mt-2 space-y-1.5" style={{ fontSize: 16 }}>{STATEMENTS.map((s, i) => <li key={s} className="flex gap-2"><span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-chip text-xs font-semibold">{i + 1}</span><span>{s}</span></li>)}</ol></div>

      <div><p className="mb-1 text-sm text-faint">Interface, 14–15px</p>
        <div className="flex flex-wrap items-center gap-2"><span className="rounded-control bg-pen px-4 py-2 text-[15px] font-semibold text-on-accent">Practice now</span><span className="rounded-control border border-edge px-4 py-2 text-[15px] font-semibold">Save for revision</span><span className="rounded-full bg-chip px-2.5 py-0.5 text-xs font-semibold">Polity</span></div>
        <p className="mt-2 text-sm text-muted">Reviewed 20 Dec 2026 · The Hindu · 4 min read</p></div>

      <div><p className="mb-1 text-sm text-faint">Numbers and rupee sign</p>
        <table className="w-full whitespace-nowrap text-sm"><tbody>{ROWS.map(([a, b, d]) => <tr key={a} className="border-t border-line"><th scope="row" className="py-1.5 pr-2 text-left font-medium">{a}</th><td className="py-1.5 pr-2 text-right tabular-nums">{b}</td><td className="py-1.5 text-right tabular-nums text-muted">{d}</td></tr>)}</tbody></table></div>

      <div><p className="mb-1 text-sm text-faint">Hindi in admin fields (falls back to Hind)</p><p lang="hi" style={{ fontSize: 17 }}>अनुच्छेद 21 जीवन और दैहिक स्वतंत्रता का संरक्षण करता है।</p></div>

      <div><p className="mb-1 text-sm text-faint">Look-alike characters</p><p className="tabular-nums" style={{ fontSize: 20, letterSpacing: '.02em' }}>Il1 O0 rn m 5S 8B 2Z</p></div>
    </article>)}
  </div>;
}

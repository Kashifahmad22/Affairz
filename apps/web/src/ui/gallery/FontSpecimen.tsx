import { OptionButton } from '../../components/OptionButton';
import { QuestionBody } from '../../components/QuestionBody';

/**
 * Typography in context: the final fonts on the real question components (QuestionBody, OptionButton), reading text, a table,
 * dashboard tiles and the Hindi fallback. Question text is synthetic and exists only to exercise each layout.
 */
const READING = 'Article 21 of the Constitution protects life and personal liberty. Over time the Supreme Court has read into it the right to livelihood, a clean environment and speedy trial, so questions on it often connect a recent judgment with the constitutional text.';
const QUESTIONS: { id: string; label: string; text: string }[] = [
  { id: 'single', label: 'Single correct', text: 'Which Article of the Constitution of India provides for the protection of life and personal liberty?' },
  { id: 'statements', label: 'Numbered statements', text: 'With reference to the Tenth Schedule, consider the following statements:\n1. It was added by the 52nd Amendment.\n2. The Speaker decides disqualification.\n3. Courts can never review the Speaker’s decision.\nWhich of the statements given above is/are correct?' },
  { id: 'ar', label: 'Assertion and reason', text: 'Given below are two statements, one is labelled as Assertion (A) and the other as Reason (R):\nAssertion (A): River capturing can change the course of a river system.\nReason (R): Headward erosion lets one stream cut into the basin of another.\nSelect the correct answer using the codes given below.' },
  { id: 'match', label: 'Match the lists', text: 'Match List-I with List-II and select the correct answer:\nList-I (Pass)\n1. Shipki La\n2. Nathu La\nList-II (State)\na. Himachal Pradesh\nb. Sikkim\nSelect the correct matching:' },
  { id: 'order', label: 'Chronology', text: "Arrange the events in order: 1. Launch of the Abhiyan 2. India's BRICS Chairship 3. Release of the Report Which of the following sequence is correct?" },
];
const OPTIONS = ['Article 14', 'Article 19', 'Article 21', 'Article 32'];
const ROWS: [string, string, string][] = [['PYQ marks', '+14.67', '2026-12-20'], ['Negative marking', '−0.33', '1/3 of marks'], ['Fee', '₹ 1,23,456.50', '78%']];
const TILES: [string, string][] = [['Questions attempted', '1,284'], ['Accuracy', '72%'], ['Day streak', '14']];

export function FontSpecimen() {
  return <div className="space-y-8">
    <div className="grid gap-5 md:grid-cols-2">
      <article aria-labelledby="type-reading" className="space-y-3 rounded-card border border-line bg-surface p-5">
        <h3 id="type-reading" className="text-2xl">Reading text</h3>
        <p className="text-[17px] leading-[1.65] md:text-lg">{READING}</p>
        <p className="text-sm text-muted">Reviewed 20 Dec 2026 · The Hindu · 4 min read</p>
        <p><span className="font-normal">Regular </span><span className="font-medium">Medium </span><span className="font-semibold">Semibold </span><span className="font-bold">Bold</span></p>
        <p className="tabular-nums text-xl tracking-wide">Il1 O0 rn m 5S 8B 2Z</p>
        <p lang="hi" className="text-[17px]">अनुच्छेद 21 जीवन और दैहिक स्वतंत्रता का संरक्षण करता है। <span className="text-sm text-muted">(Hindi in admin fields uses Hind.)</span></p>
      </article>
      <article aria-labelledby="type-tables" className="space-y-4 rounded-card border border-line bg-surface p-5">
        <h3 id="type-tables" className="text-2xl">Tables and dashboard</h3>
        <div className="overflow-x-auto" role="region" aria-label="Sample table" tabIndex={0}>
          <table className="w-full whitespace-nowrap text-sm"><caption className="sr-only">Sample figures</caption><tbody>{ROWS.map(([a, b, d]) => <tr key={a} className="border-t border-line"><th scope="row" className="py-1.5 pr-2 text-left font-medium">{a}</th><td className="py-1.5 pr-2 text-right tabular-nums">{b}</td><td className="py-1.5 text-right tabular-nums text-muted">{d}</td></tr>)}</tbody></table>
        </div>
        <dl className="grid grid-cols-3 gap-3">{TILES.map(([k, v]) => <div key={k} className="rounded-control bg-chip p-3"><dd className="font-display text-2xl font-bold tabular-nums">{v}</dd><dt className="text-xs text-muted">{k}</dt></div>)}</dl>
        <div className="flex flex-wrap items-center gap-2"><span className="rounded-control bg-pen px-4 py-2 text-[15px] font-semibold text-on-accent">Practice now</span><span className="rounded-control border border-edge px-4 py-2 text-[15px] font-semibold">Save for revision</span><span className="rounded-full bg-chip px-2.5 py-0.5 text-xs font-semibold">Polity</span></div>
      </article>
    </div>
    <div className="grid gap-5 lg:grid-cols-2">
      {QUESTIONS.map((q) => <article key={q.id} aria-label={q.label} className="space-y-4 rounded-card border border-line bg-surface p-5">
        <p className="text-sm text-faint">{q.label}</p>
        <QuestionBody text={q.text} />
        {q.id === 'single' && <div className="space-y-2">{OPTIONS.map((o, i) => <OptionButton key={o} label={'ABCD'[i]!} text={o} state={i === 2 ? 'picked' : 'idle'} onClick={() => undefined} />)}</div>}
      </article>)}
    </div>
  </div>;
}

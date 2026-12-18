import { parseQuestion, type QuestionBlock } from '../lib/questionBlocks';

const badge = 'num grid h-7 w-7 flex-none place-items-center rounded-full border border-edge bg-surface text-sm font-bold text-slate-700';
const panel = 'rounded-2xl border border-line bg-[rgb(var(--c-chip))]';

/**
 * The text of one question, laid out the way a printed paper does it: the opening line, then numbered statements,
 * an Assertion and a Reason as two blocks, or List-I and List-II as two columns, then the closing instruction.
 * `heading` makes the opening line a heading element (the question is the title of its page).
 */
export function QuestionBody({ text, heading, size = 'lg', lang }: { text: string | null | undefined; heading?: 'h1' | 'h2'; size?: 'lg' | 'md'; lang?: 'en' | 'hi' }) {
  const blocks = parseQuestion(text);
  const stemSize = size === 'lg' ? 'text-lg md:text-xl' : 'text-base md:text-lg';
  let usedHeading = false;
  return <div lang={lang} className="space-y-4">
    {blocks.map((block, index) => {
      if (block.kind === 'stem') {
        const Tag = heading && !usedHeading ? heading : 'p'; usedHeading = true;
        return <Tag key={index} className={`whitespace-pre-line font-sans font-medium leading-relaxed tracking-normal text-ink ${stemSize}`}>{block.text}</Tag>;
      }
      if (block.kind === 'note') return <p key={index} className="text-base leading-relaxed text-slate-600">{block.text}</p>;
      if (block.kind === 'statements') return <Statements key={index} block={block} />;
      if (block.kind === 'ar') return <AssertionReason key={index} block={block} />;
      return <MatchTable key={index} block={block} />;
    })}
  </div>;
}

function Statements({ block }: { block: Extract<QuestionBlock, { kind: 'statements' }> }) {
  return <ol className={`${panel} space-y-3 p-4`}>
    {block.items.map((item) => <li key={item.key} className="flex items-start gap-3"><span aria-hidden="true" className={`${badge} mt-px`}>{item.key}</span><span className="min-w-0 flex-1 pt-0.5 text-base leading-relaxed">{item.text}</span></li>)}
  </ol>;
}

function AssertionReason({ block }: { block: Extract<QuestionBlock, { kind: 'ar' }> }) {
  return <div className="space-y-3">
    <section aria-label="Assertion" className="rounded-2xl border border-line border-l-4 border-l-pen bg-surface p-4"><p className="text-sm font-semibold text-pen">Assertion (A)</p><p className="mt-1 text-base leading-relaxed">{block.assertion}</p></section>
    <section aria-label="Reason" className="rounded-2xl border border-line border-l-4 border-l-mark bg-surface p-4"><p className="text-sm font-semibold text-slate-700">Reason (R)</p><p className="mt-1 text-base leading-relaxed">{block.reason}</p></section>
  </div>;
}

/** List-I beside List-II: each row of the table is one pair of cells, so the lists stay side by side and wrap independently. */
function MatchTable({ block }: { block: Extract<QuestionBlock, { kind: 'match' }> }) {
  return <div className="overflow-hidden rounded-2xl border border-line bg-surface">
    <table className="w-full table-fixed border-collapse text-left">
      <caption className="sr-only">Match the items in List-I with List-II</caption>
      <thead><tr>{block.titles.map((title, side) => <th key={title} scope="col" className={`bg-[rgb(var(--c-chip))] px-3 py-2.5 align-bottom ${side === 0 ? 'border-r border-line' : ''}`}><span className="font-display text-base font-bold text-ink">{title}</span>{block.subtitles[side] && <span className="block text-sm font-normal text-slate-600">{block.subtitles[side]}</span>}</th>)}</tr></thead>
      <tbody>{block.rows.map((row, index) => <tr key={`${row.left.key}-${index}`} className="border-t border-line">
        {[row.left, row.right].map((cell, side) => <td key={side} className={`px-3 py-3 align-top ${side === 0 ? 'border-r border-line' : ''}`}><div className="flex items-start gap-2.5"><span aria-hidden="true" className={`${badge} h-6 w-6 text-xs ${side === 0 ? 'border-pen/50 text-pen' : ''}`}>{cell.key}</span><span className="min-w-0 flex-1 break-words pt-[3px] text-[15px] leading-snug">{cell.text}</span></div></td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

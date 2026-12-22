import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { formatLabels, labelFor, levelLabels, typeLabels } from '../lib/patternLabels';
import { formatQuestion } from '../lib/questionText';

/** The three places a past question is listed. Each keeps its own spacing and text size so the pages look exactly as before. */
const VARIANTS = {
  /** A short strip on the home page. */
  strip: { link: 'block card p-5 transition-colors hover:border-pen', question: 'p', text: 'mt-2 line-clamp-3 whitespace-pre-line' },
  /** The full question list (the question is the card's heading). */
  list: { link: 'card-link p-5 md:p-6', question: 'h2', text: 'mt-2 line-clamp-4 whitespace-pre-line text-lg leading-snug md:text-xl' },
  /** Questions suggested on an article page. */
  related: { link: 'block card p-5', question: 'p', text: 'mt-2 line-clamp-3 whitespace-pre-line font-medium' },
} as const;
export type PyqCardVariant = keyof typeof VARIANTS;

type ChipProps = { reason?: string; format?: string | null; level?: number | null; type?: string | null; levelPrefix?: string };

/** The small tags under the paper line: why it was suggested, the question style, how current the topic is, and its kind. Nothing is shown for a plain static question. */
export function PyqChips({ reason, format, level, type, levelPrefix = '' }: ChipProps) {
  return <div className="mt-2 flex flex-wrap gap-2 text-xs">
    {reason && <span className="rounded-full bg-mark-soft px-2 py-1">{reason}</span>}
    {format && format !== 'DESCRIPTIVE' && <span className="rounded-full bg-chip px-2 py-1">{labelFor(formatLabels, format)}</span>}
    {!!level && <span className="rounded-full bg-mark-soft px-2 py-1">{levelPrefix}{levelLabels[String(level)]}</span>}
    {!!level && type && <span className="rounded-full bg-chip px-2 py-1">{labelFor(typeLabels, type)}</span>}
  </div>;
}

/** One past question as a link card. `paperLine` is JSX (not a joined string) so the browser sets the text exactly as the pages always did. `note` sits under the paper line and `detail` under the tags (for example the Mains marks line). */
export function PyqCard({ id, variant, paperLine, note, chips, detail, text }: { id: string; variant: PyqCardVariant; paperLine: ReactNode; note?: ReactNode; chips: ReactNode; detail?: ReactNode; text: string }) {
  const style = VARIANTS[variant];
  const Question = style.question;
  return <Link to={`/pyqs/${id}`} className={style.link}>
    <p className="text-sm text-pen">{paperLine}</p>
    {note}
    {chips}
    {detail}
    <Question className={style.text}>{formatQuestion(text)}</Question>
  </Link>;
}

import type { HTMLAttributes } from 'react';
import { cx } from './cx';

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'highlight';
const tones: Record<BadgeTone, string> = {
  neutral: 'bg-chip text-ink',
  accent: 'bg-pen-soft text-pen',
  success: 'bg-ok-soft text-ok',
  warning: 'bg-warn-soft text-warn',
  danger: 'bg-bad-soft text-bad',
  highlight: 'bg-mark-soft text-ink',
};

/** A short status or category label. The word carries the meaning; the tone only reinforces it. Not interactive. */
export function Badge({ tone = 'neutral', className, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return <span className={cx('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold leading-5', tones[tone], className)} {...rest} />;
}

import type { ReactNode } from 'react';
import { cx } from './cx';
import { CheckCircleIcon, CloseIcon, ErrorIcon, InfoIcon, WarningIcon } from './icons';

export type AlertTone = 'info' | 'success' | 'warning' | 'danger';
const tones = {
  info: { box: 'border-pen/40 bg-pen-soft', text: 'text-pen', Icon: InfoIcon },
  success: { box: 'border-ok/40 bg-ok-soft', text: 'text-ok', Icon: CheckCircleIcon },
  warning: { box: 'border-warn/40 bg-warn-soft', text: 'text-warn', Icon: WarningIcon },
  danger: { box: 'border-bad/40 bg-bad-soft', text: 'text-bad', Icon: ErrorIcon },
} as const;

export type AlertProps = { tone?: AlertTone; title?: ReactNode; children?: ReactNode; onDismiss?: () => void; className?: string };

/**
 * An inline message. Danger interrupts (role="alert"); the rest are announced politely (role="status").
 * Always an icon plus words: colour is never the only signal.
 */
export function Alert({ tone = 'info', title, children, onDismiss, className }: AlertProps) {
  const { box, text, Icon } = tones[tone];
  return <div role={tone === 'danger' ? 'alert' : 'status'} className={cx('flex items-start gap-3 rounded-card border p-4', box, className)}>
    <Icon className={cx('mt-0.5 flex-none', text)} />
    <div className="min-w-0 flex-1 text-[15px] text-ink">{title && <p className={cx('font-semibold', text)}>{title}</p>}{children && <div className={title ? 'mt-0.5' : undefined}>{children}</div>}</div>
    {onDismiss && <button type="button" onClick={onDismiss} aria-label="Dismiss message" className="-m-2 grid h-11 w-11 flex-none place-items-center rounded-control text-muted hover:text-ink"><CloseIcon /></button>}
  </div>;
}

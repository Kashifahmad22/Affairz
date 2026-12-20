import type { ReactNode } from 'react';
import { cx } from './cx';

export type EmptyStateProps = { title: string; description?: ReactNode; action?: ReactNode; icon?: ReactNode; headingLevel?: 2 | 3 | 4; className?: string };

/** What to show when a list or screen has nothing yet: say why, and offer the next step. */
export function EmptyState({ title, description, action, icon, headingLevel = 3, className }: EmptyStateProps) {
  const Heading = `h${headingLevel}` as 'h2' | 'h3' | 'h4';
  return <div className={cx('mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-10 text-center', className)}>
    {icon && <div aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-full bg-pen-soft text-pen">{icon}</div>}
    <Heading className="text-xl">{title}</Heading>
    {description && <p className="text-muted">{description}</p>}
    {action && <div className="mt-1">{action}</div>}
  </div>;
}

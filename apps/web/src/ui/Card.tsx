import type { ElementType, HTMLAttributes } from 'react';
import { cx } from './cx';

export type CardProps = HTMLAttributes<HTMLElement> & { as?: ElementType; padding?: 'none' | 'sm' | 'md' | 'lg'; tone?: 'default' | 'subtle' };
const pad = { none: '', sm: 'p-3', md: 'p-5', lg: 'p-6 md:p-8' } as const;

/** A surface for one idea: hairline border, no shadow. Use as="section" with a heading, or as="article" for a list item. */
export function Card({ as: Tag = 'div', padding = 'md', tone = 'default', className, ...rest }: CardProps) {
  return <Tag className={cx('rounded-card border border-line', tone === 'subtle' ? 'bg-paper' : 'bg-surface', pad[padding], className)} {...rest} />;
}

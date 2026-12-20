import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cx } from './cx';
import { SpinnerIcon } from './icons';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-pen text-on-accent hover:bg-pen-hover',
  secondary: 'border border-edge bg-surface text-ink hover:bg-chip',
  quiet: 'text-pen hover:bg-pen-soft',
  danger: 'bg-bad text-on-accent hover:opacity-90',
};
/** sm (36px) is for dense desktop tables only; use md (44px, the touch minimum) or lg anywhere a thumb may tap. */
const sizes: Record<ButtonSize, string> = { sm: 'min-h-9 px-3 text-sm', md: 'min-h-11 px-4 text-[15px]', lg: 'min-h-12 px-6 text-base' };

/** The class string for a button, so a router Link or an anchor can look exactly like a Button. */
export function buttonClasses({ variant = 'primary', size = 'md', fullWidth = false }: { variant?: ButtonVariant; size?: ButtonSize; fullWidth?: boolean } = {}): string {
  return cx('inline-flex select-none items-center justify-center gap-2 rounded-control font-semibold leading-tight transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50', variants[variant], sizes[size], fullWidth && 'w-full');
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean; fullWidth?: boolean; icon?: ReactNode };

/**
 * The one button. Defaults to type="button" so it never submits a form by accident.
 * While loading it is disabled, announces busy state, and keeps its width so the layout does not jump.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant, size, loading = false, fullWidth, icon, disabled, className, children, type = 'button', ...rest }, ref) {
  return <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={cx(buttonClasses({ variant, size, fullWidth }), className)} {...rest}>
    {loading ? <SpinnerIcon width={18} height={18} /> : icon}
    <span className={loading ? 'opacity-80' : undefined}>{children}</span>
  </button>;
});

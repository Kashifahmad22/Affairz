import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cx } from './cx';

/** Shared look of every text-like control: 44px, 16px text (no iOS zoom), a 3:1 border, red border when aria-invalid. */
const control = 'w-full rounded-control border border-edge bg-surface px-3 text-base text-ink transition-colors duration-150 placeholder:text-faint hover:border-ink focus:border-pen disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-bad';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, type = 'text', ...rest }, ref) {
  return <input ref={ref} type={type} className={cx(control, 'min-h-11', className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, rows = 4, ...rest }, ref) {
  return <textarea ref={ref} rows={rows} className={cx(control, 'py-2.5', className)} {...rest} />;
});

/** A native select (best keyboard and mobile behaviour) with the theme-aware chevron from the tokens. */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...rest }, ref) {
  return <select ref={ref} className={cx(control, 'min-h-11 cursor-pointer appearance-none bg-[image:var(--select-arrow)] bg-[length:1.1rem] bg-[position:right_0.75rem_center] bg-no-repeat pr-10 text-ellipsis', className)} {...rest}>{children}</select>;
});

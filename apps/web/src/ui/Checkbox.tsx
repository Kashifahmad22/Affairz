import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cx } from './cx';

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode; description?: ReactNode };

/** A native checkbox (free keyboard and screen-reader behaviour) with a 44px hit area around a 20px box. */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox({ label, description, className, id, ...rest }, ref) {
  const auto = useId();
  const inputId = id ?? auto;
  const descId = description ? `${inputId}-desc` : undefined;
  return <div className={cx('flex min-h-11 items-start gap-3 py-2', rest.disabled && 'opacity-60', className)}>
    <input ref={ref} id={inputId} type="checkbox" aria-describedby={descId} className="mt-0.5 h-5 w-5 flex-none cursor-pointer rounded accent-[rgb(var(--c-pen))] disabled:cursor-not-allowed" {...rest} />
    <div className="min-w-0">
      <label htmlFor={inputId} className="cursor-pointer text-[15px] font-medium text-ink">{label}</label>
      {description && <p id={descId} className="text-sm text-muted">{description}</p>}
    </div>
  </div>;
});

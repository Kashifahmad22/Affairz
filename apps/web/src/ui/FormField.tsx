import { useId, type ReactNode } from 'react';
import { cx } from './cx';

/** What a control needs to be wired to its label, hint and error. Spread onto Input, Textarea, Select or any native control. */
export type FieldControlProps = { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true; required?: boolean };

export type FormFieldProps = { label: ReactNode; hint?: ReactNode; error?: ReactNode; required?: boolean; className?: string; children: (control: FieldControlProps) => ReactNode };

/**
 * A label, optional hint, optional error and the control, joined correctly:
 * label[for] -> id, hint and error -> aria-describedby, error -> aria-invalid. The error is announced when it appears.
 */
export function FormField({ label, hint, error, required, className, children }: FormFieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return <div className={cx('space-y-1.5', className)}>
    <label htmlFor={id} className="block text-sm font-semibold text-ink">{label}{required && <span className="ml-0.5 text-bad" aria-hidden="true">*</span>}</label>
    {hint && <p id={hintId} className="text-sm text-muted">{hint}</p>}
    {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined, required })}
    {error && <p id={errorId} role="alert" className="text-sm font-medium text-bad">{error}</p>}
  </div>;
}

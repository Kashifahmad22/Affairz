import * as React from 'react';

/**
 * Accessible form field: a visible <label>, optional hint and error text, wired to the control with
 * htmlFor/id, aria-describedby and aria-invalid. Pass exactly one control as the child:
 *
 *   <Field label="Headline" hint="Shown on the card" error={errors.headline}>
 *     <input value={...} onChange={...} className="field field-full" required />
 *   </Field>
 *
 * The control keeps its own props (value, onChange, required...). Field only adds id, aria-invalid and
 * aria-describedby. Use `fieldClass` for the shared control look. If the child is a checkbox or radio,
 * pass `inline` so the label sits beside it.
 */
export const fieldClass = 'field field-full';

type ControlProps = { id?: string; required?: boolean; 'aria-invalid'?: boolean; 'aria-describedby'?: string };

export function Field({ label, hint, error, inline = false, className = '', children }: { label: React.ReactNode; hint?: React.ReactNode; error?: React.ReactNode; inline?: boolean; className?: string; children: React.ReactElement<ControlProps> }) {
  const uid = React.useId();
  const id = children.props.id ?? `f${uid}`;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [children.props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined;
  const control = React.cloneElement(children, { id, 'aria-describedby': describedBy, ...(error ? { 'aria-invalid': true } : {}) });
  const text = <span className="text-sm font-semibold text-ink">{label}{children.props.required && <span className="font-normal text-slate-600"> (required)</span>}</span>;
  if (inline) return <div className={className}><label htmlFor={id} className="flex min-h-[44px] items-center gap-2">{control}{text}</label>{hint && <p id={hintId} className="text-sm text-slate-600">{hint}</p>}{error && <p id={errorId} role="alert" className="mt-1 text-sm text-bad">{error}</p>}</div>;
  return <div className={className}>
    <label htmlFor={id} className="mb-1.5 block">{text}</label>
    {hint && <p id={hintId} className="mb-1.5 text-sm text-slate-600">{hint}</p>}
    {control}
    {error && <p id={errorId} role="alert" className="mt-1 text-sm text-bad">{error}</p>}
  </div>;
}

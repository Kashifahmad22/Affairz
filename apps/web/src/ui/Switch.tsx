import { useId, type ReactNode } from 'react';
import { cx } from './cx';

export type SwitchProps = { checked: boolean; onCheckedChange: (checked: boolean) => void; label: ReactNode; description?: ReactNode; disabled?: boolean; className?: string; id?: string };

/**
 * An on/off setting that takes effect immediately (use a Checkbox for a choice that is submitted later).
 * A button with role="switch": Space and Enter toggle it. The state is stated in aria-checked, never by colour alone:
 * the thumb moves and the track changes.
 */
export function Switch({ checked, onCheckedChange, label, description, disabled, className, id }: SwitchProps) {
  const auto = useId();
  const switchId = id ?? auto;
  const labelId = `${switchId}-label`;
  const descId = description ? `${switchId}-desc` : undefined;
  return <div className={cx('flex min-h-11 items-center justify-between gap-4', disabled && 'opacity-60', className)}>
    <div className="min-w-0">
      <span id={labelId} className="block text-[15px] font-medium text-ink">{label}</span>
      {description && <span id={descId} className="block text-sm text-muted">{description}</span>}
    </div>
    <button type="button" role="switch" id={switchId} aria-checked={checked} aria-labelledby={labelId} aria-describedby={descId} disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cx('relative inline-flex h-7 w-12 flex-none items-center rounded-full transition-colors duration-150 disabled:cursor-not-allowed', checked ? 'bg-pen' : 'bg-edge')}>
      <span aria-hidden="true" className={cx('absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-on-accent shadow-card transition-transform duration-150', checked && 'translate-x-5')} />
    </button>
  </div>;
}

import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './cx';
import { CloseIcon } from './icons';

export type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** 'alertdialog' for a confirmation that needs an answer (delete, discard). Then the scrim does not close it. */
  role?: 'dialog' | 'alertdialog';
  /** Element to focus first. Defaults to the first control inside; the dialog box itself if there is none. */
  initialFocusRef?: RefObject<HTMLElement>;
  size?: 'sm' | 'md' | 'lg';
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const sizes = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' } as const;

/**
 * A modal dialog. While open: focus moves in and is trapped, Esc closes, the page behind is inert and does not scroll,
 * and on close focus returns to the control that opened it. Rendered in a portal on <body>.
 */
export function Dialog({ open, onClose, title, description, children, footer, role = 'dialog', initialFocusRef, size = 'md' }: DialogProps) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const portalHost = box.current?.closest('[data-dialog-root]') ?? null;
    // Make everything else on the page inert, remembering what was already inert so it is restored exactly.
    const touched: { el: Element; inert: boolean; hidden: string | null }[] = [];
    for (const el of Array.from(document.body.children)) {
      if (el === portalHost || el.tagName === 'SCRIPT') continue;
      touched.push({ el, inert: el.hasAttribute('inert'), hidden: el.getAttribute('aria-hidden') });
      el.setAttribute('inert', ''); el.setAttribute('aria-hidden', 'true');
    }
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const first = initialFocusRef?.current ?? box.current?.querySelector<HTMLElement>('[data-autofocus]') ?? box.current?.querySelector<HTMLElement>(FOCUSABLE) ?? box.current;
    first?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); closeRef.current(); return; }
      if (event.key !== 'Tab' || !box.current) return;
      const items = Array.from(box.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.hasAttribute('hidden'));
      if (items.length === 0) { event.preventDefault(); box.current.focus(); return; }
      const [head, tail] = [items[0]!, items[items.length - 1]!];
      const active = document.activeElement;
      if (event.shiftKey && (active === head || active === box.current)) { event.preventDefault(); tail.focus(); }
      else if (!event.shiftKey && active === tail) { event.preventDefault(); head.focus(); }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = overflow;
      for (const { el, inert, hidden } of touched) {
        if (!inert) el.removeAttribute('inert');
        if (hidden === null) el.removeAttribute('aria-hidden'); else el.setAttribute('aria-hidden', hidden);
      }
      if (opener?.isConnected) opener.focus();
    };
  }, [open, initialFocusRef]);

  if (!open) return null;
  return createPortal(
    <div data-dialog-root className="fixed inset-0 z-50 grid place-items-end sm:place-items-center">
      <div aria-hidden="true" onClick={role === 'dialog' ? onClose : undefined} className="absolute inset-0 animate-fade bg-overlay/50" />
      <div ref={box} role={role} aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={description ? `${id}-desc` : undefined} tabIndex={-1}
        className={cx('relative flex max-h-[90dvh] w-full animate-dialog flex-col rounded-t-card border border-line bg-surface shadow-lift sm:rounded-card', sizes[size])}>
        <div className="flex items-start justify-between gap-4 p-5 pb-2">
          <div className="min-w-0"><h2 id={`${id}-title`} className="text-xl">{title}</h2>{description && <p id={`${id}-desc`} className="mt-1 text-muted">{description}</p>}</div>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="-mr-2 -mt-1 grid h-11 w-11 flex-none place-items-center rounded-control text-muted hover:bg-chip hover:text-ink"><CloseIcon /></button>
        </div>
        {children && <div className="overflow-y-auto px-5 py-3">{children}</div>}
        {footer && <div className="flex flex-col-reverse gap-2 p-5 pt-3 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>, document.body);
}

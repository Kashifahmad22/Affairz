import type { ReactNode } from 'react';

/** A titled block of the gallery with a short note on when to use what is shown. */
export function Section({ id, title, note, children }: { id: string; title: string; note?: ReactNode; children: ReactNode }) {
  return <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 space-y-5 border-t border-line pt-10">
    <div className="max-w-2xl space-y-1"><h2 id={`${id}-h`}>{title}</h2>{note && <p className="text-muted">{note}</p>}</div>
    {children}
  </section>;
}

export function Specimen({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return <figure className={`space-y-2 ${className}`}><div className="flex flex-wrap items-center gap-3">{children}</div><figcaption className="text-sm text-faint">{label}</figcaption></figure>;
}

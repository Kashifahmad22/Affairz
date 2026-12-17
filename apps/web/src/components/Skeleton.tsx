/** Placeholder shapes shown while data loads, so the page keeps its layout instead of jumping. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`skeleton ${className}`} />;
}

/** A stack of card-shaped placeholders for lists. */
export function SkeletonList({ rows = 3, label = 'Loading' }: { rows?: number; label?: string }) {
  return <div role="status" aria-live="polite" aria-label={label} className="space-y-3">
    <span className="sr-only">{label}…</span>
    {Array.from({ length: rows }, (_, i) => <div key={i} className="card space-y-3 p-5"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-5 w-4/5" /><Skeleton className="h-4 w-full" /></div>)}
  </div>;
}

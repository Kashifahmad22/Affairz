import { sectionDomId, type SectionId } from '../../lib/articleView';

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Moves to a section without changing the page address: scrolls it into view and puts keyboard focus on its heading. */
export function goToSection(id: SectionId) {
  const target = document.getElementById(sectionDomId(id));
  if (!target) return;
  target.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  const heading = target.querySelector<HTMLElement>('h2, h1') ?? target;
  heading.focus({ preventScroll: true });
}

/** Jump links to the parts of the article that exist. Stays under the top bar while reading. */
export function SectionNav({ sections }: { sections: { id: SectionId; label: string }[] }) {
  if (sections.length < 2) return null;
  return <nav aria-label="On this page" className="sticky top-14 z-20 -mx-4 border-b border-line bg-surface/95 px-4 py-2 backdrop-blur md:top-16 md:mx-0 md:rounded-full md:border md:px-2"><ul className="flex gap-1 overflow-x-auto">{sections.map((section) => <li key={section.id}><a href={`#${sectionDomId(section.id)}`} onClick={(event) => { event.preventDefault(); goToSection(section.id); }} className="inline-flex min-h-[40px] items-center rounded-full px-4 text-sm font-medium text-muted hover:bg-chip hover:text-ink">{section.label}</a></li>)}</ul></nav>;
}

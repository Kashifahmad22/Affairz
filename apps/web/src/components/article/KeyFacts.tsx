import { sectionDomId } from '../../lib/articleView';

export function KeyFacts({ facts }: { facts: string[] }) {
  return <section id={sectionDomId('facts')} aria-labelledby="facts-heading" className="card scroll-mt-28 p-6"><h2 id="facts-heading" tabIndex={-1} className="text-2xl">Key facts</h2><ul className="mt-4 list-disc space-y-2 pl-5">{facts.map((fact) => <li key={fact}>{fact}</li>)}</ul></section>;
}

export function KeyFacts({ facts }: { facts: string[] }) {
  return <section className="card p-6"><h2 className="text-2xl">Important facts</h2><ul className="mt-4 list-disc space-y-2 pl-5">{facts.map((fact) => <li key={fact}>{fact}</li>)}</ul></section>;
}

/**
 * Makes everything on the page except `keep` (and the ancestors that lead to it) inert and hidden from assistive technology,
 * and returns a function that restores each element exactly as it was, including anything that was already inert or aria-hidden.
 * Unlike a dialog in a portal, the admin drawer lives inside <main>, so the walk goes down from <body> through the ancestors of `keep`
 * and inerts every sibling it meets on the way: the skip link, the top bar, the rest of <main>, the bottom tabs.
 */
export function inertOutside(keep: readonly Element[], root: HTMLElement = document.body): () => void {
  const touched: { el: Element; inert: boolean; hidden: string | null }[] = [];
  const isKept = (el: Element) => keep.includes(el);
  const leadsToKept = (el: Element) => keep.some((k) => el.contains(k));
  const walk = (parent: Element) => {
    for (const child of Array.from(parent.children)) {
      if (child.tagName === 'SCRIPT' || isKept(child)) continue;
      if (leadsToKept(child)) { walk(child); continue; }
      touched.push({ el: child, inert: child.hasAttribute('inert'), hidden: child.getAttribute('aria-hidden') });
      child.setAttribute('inert', '');
      child.setAttribute('aria-hidden', 'true');
    }
  };
  walk(root);
  return () => {
    for (const { el, inert, hidden } of touched) {
      if (!inert) el.removeAttribute('inert');
      if (hidden === null) el.removeAttribute('aria-hidden'); else el.setAttribute('aria-hidden', hidden);
    }
  };
}

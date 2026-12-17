/**
 * Keeps the nodes from `start` to `end` right after `anchor`.
 *
 * React moves only the nodes it rendered: on a keyed reorder the anchor moves and the nodes
 * placed after it stay. The observer puts them back in the same task, before paint. Returns
 * the function that stops watching.
 */
export function keepAfter(anchor: Node, start: Node, end: Node): () => void {
  const parent = anchor.parentNode!;
  const observer = new MutationObserver(() => {
    if (anchor.parentNode !== parent || anchor.nextSibling === start) return;
    const after = anchor.nextSibling;
    for (let node: Node | null = start; node; ) {
      const next: Node | null = node.nextSibling;
      parent.insertBefore(node, after);
      if (node === end) break;
      node = next;
    }
  });
  observer.observe(parent, { childList: true });
  return () => observer.disconnect();
}

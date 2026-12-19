/**
 * When deferred work starts: shared by `deferred()` (the `load:` directive) and the React and Vue
 * boundaries, so a component and a guest wait for the same signal in the same way.
 */

/**
 * The elements among `nodes` an IntersectionObserver can report on. An element with
 * `display: contents` has no box, so its children stand in for it; a `<template>` never renders.
 */
export function boxesOf(nodes: readonly Node[]): Element[] {
  const out: Element[] = [];
  const visit = (node: Node): void => {
    if (node.nodeType !== 1) return;
    const element = node as Element;
    if (element.localName === 'template') return;
    if (getComputedStyle(element).display === 'contents') {
      for (const child of element.children) visit(child);
      return;
    }
    out.push(element);
  };
  for (const node of nodes) visit(node);
  return out;
}

/**
 * Calls `start` once, when any element of `nodes` comes into view, and returns the cancel. With
 * no observer, or nothing on the page with a box, it starts at once: a missing signal degrades to
 * loading, never to waiting for good.
 */
export function whenVisible(nodes: readonly Node[], start: () => void, rootMargin = '0px'): () => void {
  const boxes = typeof IntersectionObserver === 'function' ? boxesOf(nodes) : [];
  if (!boxes.length) {
    start();
    return () => {};
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      start();
    },
    { rootMargin },
  );
  for (const box of boxes) observer.observe(box);
  return () => observer.disconnect();
}

/** Calls `start` when the main thread is free, and returns the cancel. Safari has no `requestIdleCallback`. */
export function whenIdle(start: () => void): () => void {
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(start);
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(start, 1);
  return () => clearTimeout(id);
}

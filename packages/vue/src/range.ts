import { createStaticVNode, type VNode } from 'vue';

/**
 * Two comments Vue renders as one static vnode. Vue moves and removes a static vnode as the span
 * from its first node to its last, so nodes another framework puts between the two go with it.
 */
export function rangeVNode(): VNode {
  return createStaticVNode('<!--fx[--><!--fx]-->', 2);
}

/** The second comment of a mounted `rangeVNode()`: insert before it to stay inside the range. */
export function rangeEnd(vnode: VNode): Node {
  return vnode.anchor as Node;
}

/** Opens a range on the server. Vue hydrates a static vnode only from an element or a text. */
export const RANGE_OPEN = 'template';
const RANGE_CLOSE = 'fx]';

/**
 * A range the server rendered: `<template data-fx>`, Fluixi's markup, `<!--fx]-->`, with
 * `data-fx-ssr` on the template when the markup is there to hydrate.
 */
export function serverRangeVNode(html: string | undefined): VNode {
  return createStaticVNode(`${rangeOpen(html !== undefined)}${html ?? ''}<!--${RANGE_CLOSE}-->`, 2);
}

/**
 * A server range whose markup holds Vue content: the two halves go on either side of it. Each
 * half alone is not balanced HTML, which a server render writes as it is.
 */
export function serverRangeAround(before: string, after: string): [VNode, VNode] {
  return [createStaticVNode(`${rangeOpen(true)}${before}`, 1), createStaticVNode(`${after}<!--${RANGE_CLOSE}-->`, 1)];
}

const rangeOpen = (sent: boolean) => `<${RANGE_OPEN} data-fx${sent ? ' data-fx-ssr' : ''}></${RANGE_OPEN}>`;

/** Whether `node` opens a server range. */
export function opensRange(node: Node | null): node is Element {
  return node?.nodeType === 1 && (node as Element).localName === RANGE_OPEN && (node as Element).hasAttribute('data-fx');
}

/**
 * The static vnode that adopts a server range starting at `open`. Its node count runs to the
 * matching close; empty content tells Vue to adopt the nodes as they are. Created once and
 * rendered again unchanged, so a dev build never replaces the content as a changed static.
 */
export function hydratingRangeVNode(open: Element): VNode {
  let count = 0;
  let depth = 0;
  for (let node: Node | null = open; node; node = node.nextSibling) {
    count++;
    if (opensRange(node)) depth++;
    else if (node.nodeType === 8 && (node as Comment).data === RANGE_CLOSE && --depth === 0) break;
  }
  return createStaticVNode('', count);
}

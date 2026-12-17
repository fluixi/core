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

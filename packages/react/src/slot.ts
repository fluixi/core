import { createElement, useLayoutEffect, useRef } from 'react';
import { keepAfter } from './keep-after.js';

/** Places a node Fluixi owns, the children of a React guest, where the guest puts `children`. */
export function Slot({ node }: { node: Node }) {
  const anchor = useRef<HTMLTemplateElement>(null);
  useLayoutEffect(() => {
    const at = anchor.current!;
    at.parentNode!.insertBefore(node, at.nextSibling);
    const stop = keepAfter(at, node, node);
    return () => {
      stop();
      node.parentNode?.removeChild(node);
    };
  }, [node]);
  return createElement('template', { ref: anchor });
}

import { createElement, Fragment, useLayoutEffect, useRef } from 'react';
import { Portals, type PortalHost } from './portal-host.js';
import { keepAfter } from './keep-after.js';

/**
 * Places a node Fluixi owns, the children of a React guest, where the guest puts `children`.
 * The React guests inside those children render here too, through `host`, under the guest's
 * providers.
 */
export function Slot({ node, host }: { node: Node; host?: PortalHost }) {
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
  const at = createElement('template', { ref: anchor });
  return host ? createElement(Fragment, null, at, createElement(Portals, { host })) : at;
}

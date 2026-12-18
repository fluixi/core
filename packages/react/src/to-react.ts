import { createContext, createElement, Fragment, useContext, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  BOUNDARY_TAG,
  ChildrenScope,
  type Container,
  type HydrateTrigger,
  propsBridge,
  type PropsBridge,
  renderForHost,
  SERVER_RENDERED_ATTRIBUTE,
  styleBoundaries,
  underOwner,
  whenTriggered,
  withGuestHost,
} from '@fluixi/core/interop';
import { hydrate, isServer, mount } from '@fluixi/dom';
import { keepAfter } from './keep-after.js';
import { PortalHost, Portals } from './portal-host.js';
import { reactRenderer } from './renderer.js';

export interface ToReactOptions {
  /** `auto` places the component's nodes among its React siblings; `boundary` wraps them in `<fluixi-boundary>`. */
  container?: Container;
  /** When a server-rendered component hydrates: `load`, `idle` (the default) or `visible`. */
  hydrate?: HydrateTrigger;
}

type FluixiComponent<P> = (props: P) => unknown;

/**
 * A component's props, read from its type: inferring them from the argument fails for a generic
 * component, whose type parameters then fall to their constraints here.
 */
type PropsOf<C> = C extends (props: infer P extends object) => unknown ? P : object;

/** The props a React element passes: the component's own, with React children. */
type WithReactChildren<P> = P extends unknown ? Omit<P, 'children'> & { children?: ReactNode } : never;

/** The scope of the Fluixi component whose React children these are. */
const Scope = createContext<ChildrenScope | null>(null);

const noSubscription = () => () => {};
const onClient = () => false;
const onServer = () => true;

/**
 * A Fluixi component as a React component.
 *
 * With no container, React renders a `<template>` and the component's nodes follow it in the
 * same parent, so `ul > li` and flex or grid layout see them as written. Props reach the
 * component as getters, each updating on its own; function props stay the same function for
 * the component's life and call React's latest one. React children arrive as a node the
 * component places through `props.children`.
 *
 * In a React server render the component renders in a `<fluixi-boundary>`: React has no way to
 * send markup without an element. The server entry calls `installServerRenderer()` from
 * `@fluixi/dom/server` once. The client hydrates that markup when `options.hydrate` fires. A
 * component with React children renders on the client only, for now.
 */
export function toReact<C extends FluixiComponent<any>>(component: C, options: ToReactOptions = {}) {
  type P = PropsOf<C>;
  function FluixiComponent(props: WithReactChildren<P>) {
    const host = useRef<Element>(null);
    const bridge = useRef<PropsBridge<P>>(null);
    const id = useId();
    // True while React renders on the server and while it hydrates what the server sent. Kept
    // from the first render: the one React makes after hydration must not change the element.
    const early = useSyncExternalStore(noSubscription, onClient, onServer);
    const [fromServer] = useState(early);
    const [slot] = useState(() => (isServer() ? null : document.createElement(BOUNDARY_TAG)));
    // React components the Fluixi one renders join this tree here, under its providers.
    const [guests] = useState(() => new PortalHost());
    // Where the component reads its React children: Fluixi components among them mount there.
    const [scope] = useState(() => new ChildrenScope());
    const outer = useContext(Scope);
    const { children, ...rest } = props;
    const next = rest as Record<string, unknown>;
    const hasChildren = children !== undefined;
    if (hasChildren && slot) next.children = slot;
    const wrapped = fromServer || options.container === 'boundary';
    // The server sent no children: hydration must not meet the portal that carries them.
    const [portalReady, setPortalReady] = useState(!fromServer);

    useLayoutEffect(() => {
      styleBoundaries();
      const anchor = host.current!;
      const own = propsBridge<P>(scope);
      own.write(next);
      bridge.current = own;
      const code = withGuestHost(reactRenderer, guests, () => component(own.props));
      let dispose: (() => void) | undefined;
      let cancel: (() => void) | undefined;
      let stop: (() => void) | undefined;
      const end = () => {
        cancel?.();
        stop?.();
        dispose?.();
        cancel = stop = dispose = undefined;
      };
      const place = () => {
        if (anchor.hasAttribute(SERVER_RENDERED_ATTRIBUTE)) {
          anchor.removeAttribute(SERVER_RENDERED_ATTRIBUTE);
          cancel = whenTriggered(options.hydrate ?? 'idle', anchor, () => {
            // Its own resource ids: the page's server data belongs to the page's root.
            dispose = hydrate(code, anchor, { resourceNamespace: `fx-react${id}`, scope: true });
          });
        } else if (wrapped) {
          dispose = mount(code, { parent: anchor });
        } else {
          const parent = anchor.parentNode!;
          const before = anchor.nextSibling;
          dispose = mount(code, { parent, before });
          stop = keepAfter(anchor, anchor.nextSibling!, before ? before.previousSibling! : parent.lastChild!);
        }
      };
      // Inside another Fluixi component's React children: mount once it reads them, under it.
      const unwatch = outer ? outer.watch((owner) => (end(), underOwner(owner, place))) : (place(), undefined);
      return () => {
        unwatch?.();
        end();
        bridge.current = null;
      };
    }, []);

    useLayoutEffect(() => {
      bridge.current?.write(next);
      if (!portalReady) setPortalReady(true);
    });

    const portal = hasChildren && slot && portalReady ? createPortal(createElement(Scope.Provider, { value: scope }, children), slot) : null;
    let anchor;
    if (fromServer) {
      // The markup is React's to send and Fluixi's to adopt: React leaves an element's content
      // alone when it comes through dangerouslySetInnerHTML and stays the same.
      const html = isServer() && !hasChildren ? serverHtml(component, next as P) : undefined;
      anchor = createElement(BOUNDARY_TAG, {
        ref: host,
        style: { display: 'contents' },
        suppressHydrationWarning: true,
        dangerouslySetInnerHTML: { __html: html ?? '' },
        ...(html === undefined ? {} : { [SERVER_RENDERED_ATTRIBUTE]: '' }),
      });
    } else {
      anchor = createElement(wrapped ? BOUNDARY_TAG : 'template', { ref: host });
    }
    return createElement(Fragment, null, anchor, portal, createElement(Portals, { host: guests }));
  }

  FluixiComponent.displayName = `Fluixi(${component.name || 'Component'})`;
  return FluixiComponent;
}

function serverHtml<P extends object>(component: FluixiComponent<P>, props: P): string | undefined {
  const own = propsBridge<P>();
  own.write(props as Record<string, unknown>);
  return renderForHost('React', () => component(own.props));
}

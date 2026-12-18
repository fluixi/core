import { createContext, createElement, Fragment, useContext, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import * as ReactApi from 'react';
import { createPortal, flushSync } from 'react-dom';
import {
  BOUNDARY_TAG,
  ChildrenScope,
  type Container,
  type HydrateTrigger,
  propsBridge,
  type PropsBridge,
  renderForHostAsync,
  SERVER_RENDERED_ATTRIBUTE,
  styleBoundaries,
  underOwner,
  whenTriggered,
  withGuestHost,
} from '@fluixi/core/interop';
import { createNativeElement, hydrate, isServer, mount, spread } from '@fluixi/dom';
import { createChildOwner, disposeScope, type Owner } from '@fluixi/reactive/signal';
import { keepAfter } from './keep-after.js';
import { PortalHost, Portals } from './portal-host.js';
import { reactRenderer } from './renderer.js';
import { CLOSE_ATTRIBUTE, OPEN_ATTRIBUTE, SLOT_ATTRIBUTE, splitAtSlot } from './splice.js';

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
 * `@fluixi/dom/server` once. The client hydrates that markup when `options.hydrate` fires.
 *
 * React children render on the server too, with React's context, inside the Fluixi markup: the
 * server passes its HTML through `spliceServerHtml` or `serverHtmlSpliceStream`, which put the
 * Fluixi markup around them. Until the component hydrates, its children are the server's HTML;
 * then React renders them where they stand.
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
    // The server sent the children in the Fluixi markup: they stay there until it hydrates.
    const held = useRef(false);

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
          const server = slot ? serverSlot(anchor) : undefined;
          held.current = !!server;
          let inEffect = true;
          cancel = whenTriggered(options.hydrate ?? 'idle', anchor, () => {
            // Only now: an effect cleaned up before the trigger (StrictMode runs effects twice)
            // leaves the server markup for the next run to hydrate.
            anchor.removeAttribute(SERVER_RENDERED_ATTRIBUTE);
            if (server && slot) {
              // The client's slot takes the server's place; React renders the children into it
              // before Fluixi adopts the markup around it, in one task, so nothing flashes.
              server.replaceWith(slot);
              held.current = false;
              if (inEffect) setPortalReady(true);
              else flushSync(() => setPortalReady(true));
            }
            // Its own resource ids: the page's server data belongs to the page's root.
            dispose = hydrate(code, anchor, { resourceNamespace: `fx-react${id}`, scope: true });
          });
          inEffect = false;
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
      if (!portalReady && !held.current) setPortalReady(true);
    });

    const portal = hasChildren && slot && portalReady ? createPortal(createElement(Scope.Provider, { value: scope }, children), slot) : null;
    let anchor;
    if (fromServer) {
      // The markup is React's to send and Fluixi's to adopt: React leaves an element's content
      // alone when it comes through dangerouslySetInnerHTML and stays the same.
      const boundary = (html: string | undefined): ReactNode => {
        const parts = hasChildren && html !== undefined ? splitAtSlot(html) : undefined;
        const own = { ref: host, style: { display: 'contents' }, suppressHydrationWarning: true };
        const sent = html === undefined ? {} : { [SERVER_RENDERED_ATTRIBUTE]: '' };
        return parts
          ? // React renders the children here, with its context; the splice puts the markup around them.
            createElement(
              BOUNDARY_TAG,
              { ...own, ...sent },
              createElement('template', { [OPEN_ATTRIBUTE]: parts.before }),
              createElement(Scope.Provider, { value: scope }, children),
              createElement('template', { [CLOSE_ATTRIBUTE]: parts.after }),
            )
          : createElement(BOUNDARY_TAG, { ...own, ...sent, dangerouslySetInnerHTML: { __html: html ?? '' } });
      };
      const html = isServer() ? serverHtml(component, next as P, hasChildren ? scope : undefined, outer) : undefined;
      // A guest inside renders asynchronously: React waits for it in a child, which is all it
      // renders again when the markup is in.
      anchor = typeof html === 'object' ? createElement(Await, { markup: html, render: boundary }) : boundary(html);
    } else {
      anchor = createElement(wrapped ? BOUNDARY_TAG : 'template', { ref: host });
    }
    return createElement(Fragment, null, anchor, portal, createElement(Portals, { host: guests }));
  }

  FluixiComponent.displayName = `Fluixi(${component.name || 'Component'})`;
  return FluixiComponent;
}

/**
 * How long a component's server state outlives its markup, so React can render the children
 * that read it. React gives no signal when a request's render is over; a child that suspends
 * renders after the shell, within React Router's stream timeout and well within this.
 */
const KEEP_FOR_CHILDREN_MS = 60_000;

/**
 * The component's markup on the server. `scope` records where it places its children, so a
 * component React renders among them reads the context there, as on the client; `outer` is the
 * scope of the component this one is a child of.
 */
function serverHtml<P extends object>(
  component: FluixiComponent<P>,
  props: P,
  scope: ChildrenScope | undefined,
  outer: ChildrenScope | null,
): string | Promise<string> | undefined {
  const own = propsBridge<P>(scope);
  let parent: Owner | null = null;
  outer?.watch((at) => (parent = at))();
  // Below the parent's kept owner, a child goes when its parent goes. A component with children
  // keeps its own state past the end of its string render, for those children to read.
  const owner = parent ? createChildOwner(parent) : scope ? keep() : null;
  return renderForHostAsync('React', () =>
    underOwner(owner, () => {
      // An empty element where the component places its children: React fills it.
      const slot = scope ? createNativeElement(BOUNDARY_TAG) : undefined;
      if (slot) spread({ element: slot, props: { [SLOT_ATTRIBUTE]: '' } });
      own.write(slot ? { ...(props as Record<string, unknown>), children: slot } : (props as Record<string, unknown>));
      return component(own.props);
    }),
  );
}

/** The slot the server rendered for this component's children, not one of a component inside it. */
function serverSlot(anchor: Element): Element | undefined {
  if (anchor.querySelector(`template[${OPEN_ATTRIBUTE}]`)) {
    console.error('[fluixi] A toReact component with React children was server rendered, but the HTML was not spliced. Pass it through spliceServerHtml() or serverHtmlSpliceStream() from @fluixi/react.');
  }
  for (const element of anchor.querySelectorAll(`[${SLOT_ATTRIBUTE}]`)) {
    if (element.parentElement?.closest(`[${SLOT_ATTRIBUTE}], ${BOUNDARY_TAG}[${SERVER_RENDERED_ATTRIBUTE}]`) === anchor) return element;
  }
  return undefined;
}

/** An owner no render disposes, disposed once React is done with it. */
function keep(): Owner {
  const owner = createChildOwner(null);
  const timer = setTimeout(() => disposeScope(owner), KEEP_FOR_CHILDREN_MS);
  (timer as { unref?: () => void }).unref?.();
  return owner;
}

type Tracked = Promise<string> & { status?: 'pending' | 'fulfilled' | 'rejected'; value?: string };

/** Reads the markup, suspending React's server render until it is in. */
function Await({ markup, render }: { markup: Tracked; render: (html: string | undefined) => ReactNode }): ReactNode {
  const use = (ReactApi as { use?: <T>(promise: Promise<T>) => T }).use;
  if (use) return render(use(markup));
  // React 18 has no `use`: a thrown promise suspends, and the status says when it is in.
  if (markup.status === 'fulfilled') return render(markup.value);
  // The component renders on the client instead.
  if (markup.status === 'rejected') return render(undefined);
  if (!markup.status) {
    markup.status = 'pending';
    markup.then(
      (value) => Object.assign(markup, { status: 'fulfilled', value }),
      () => (markup.status = 'rejected'),
    );
  }
  throw markup;
}

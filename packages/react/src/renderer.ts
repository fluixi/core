import { createElement, Component, type ComponentType, type ReactElement, type ReactNode, version } from 'react';
import { createPortal } from 'react-dom';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import type { Renderer, Target } from '@fluixi/core/interop';
import { Slot } from './slot.js';
import { PortalHost } from './portal-host.js';

/** What `setupReactRoots` placed around every top-level root. */
let rootWrapper: ComponentType<{ children?: ReactNode }> | undefined;

/**
 * A component placed around every React guest that is a tree of its own, on the server and in the
 * browser: the app's providers (theme, styles cache, query client). Guests nested in another's
 * Fluixi children belong to that tree and are inside it already. Call it once, before any guest
 * renders; `@fluixi/start` calls it with `frameworks.react.setup`.
 */
export function setupReactRoots(wrapper: ComponentType<{ children?: ReactNode }> | undefined): void {
  rootWrapper = wrapper;
}

/** A top-level root's element, inside the app's wrapper when it set one. */
function wrapped(element: ReactElement): ReactElement {
  return rootWrapper ? createElement(rootWrapper, null, element) : element;
}

/** React 19 reports errors no boundary caught through the root; React 18 needs one of its own. */
const rootReportsErrors = Number.parseInt(version, 10) >= 19;

interface CatchProps {
  onError(error: unknown): void;
  children?: ReactNode;
}

/** Catches what the guest's own boundaries let through, on React 18. */
class Catch extends Component<CatchProps, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** React knows a class as `className`; a page may write `class`, as it does on any component. */
function named(props: object): object {
  const { class: name, ...rest } = props as Record<string, unknown>;
  return name === undefined ? props : { ...rest, className: rest['className'] ?? name };
}

/**
 * What the root renders. The server builds the same tree as the client, wrapper included, so
 * hydration matches and `useId` gives the same ids on both sides.
 */
function tree(
  component: ComponentType<any>,
  props: object,
  slot: Node | undefined,
  onError: (error: unknown) => void,
  host?: PortalHost,
  catchHere = !rootReportsErrors,
): ReactElement {
  const own = named(props);
  // Without a slot, `children` in the props is the text the page wrote, if any.
  const element = slot ? createElement(component, own, createElement(Slot, { node: slot, host })) : createElement(component, own);
  return catchHere ? createElement(Catch, { onError }, element) : element;
}

let portals = 0;

/**
 * Renders React components inside a Fluixi tree, each in its own `<fluixi-boundary>`. One
 * inside the Fluixi children of another React tree renders as a portal of that tree, so it
 * reads the context the tree provides.
 */
export const reactRenderer: Renderer<ComponentType<any>> = {
  name: 'react',
  placement: 'element',
  createHost: () => new PortalHost(),
  mount(target: Target, component, props, { hydrate, id, slots, onError, host, parent }) {
    if (!(target instanceof Element)) throw new Error('[fluixi] a React guest needs an element to mount in.');
    const slot = slots.default;
    const own = host as PortalHost | undefined;
    if (parent instanceof PortalHost) {
      const key = `fx${portals++}`;
      // The outer tree renders it from scratch: a portal cannot adopt server markup.
      if (hydrate) target.textContent = '';
      // Its errors stop here and go to its own Fluixi boundary, not the outer tree's.
      const render = (next: object) => parent.set(key, createPortal(tree(component, next, slot, onError, own, true), target, key));
      render(props);
      return {
        update: render,
        unmount: () => queueMicrotask(() => parent.delete(key)),
      };
    }
    const options = { identifierPrefix: id, ...(rootReportsErrors ? { onUncaughtError: onError } : {}) };
    let root: Root;
    if (hydrate) root = hydrateRoot(target, wrapped(tree(component, props, slot, onError, own)), options);
    else {
      root = createRoot(target, options);
      root.render(wrapped(tree(component, props, slot, onError, own)));
    }
    return {
      update: (next) => root.render(wrapped(tree(component, next, slot, onError, own))),
      // React refuses a synchronous unmount while it renders, which is when a React host disposes Fluixi.
      unmount: () => queueMicrotask(() => root.unmount()),
    };
  },
  // Loaded when first used, so a client bundle does not carry React's server renderer.
  async renderToString(component, props, _slots, id) {
    const { renderToString } = await import('react-dom/server');
    return renderToString(wrapped(tree(component, props, undefined, () => {})), { identifierPrefix: id });
  },
};

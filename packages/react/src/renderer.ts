import { createElement, Component, type ComponentType, type ReactElement, type ReactNode, version } from 'react';
import { createPortal } from 'react-dom';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import type { Renderer, Target } from '@fluixi/core/interop';
import { Slot } from './slot.js';
import { PortalHost } from './portal-host.js';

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
  const element = createElement(component, props, slot ? createElement(Slot, { node: slot, host }) : undefined);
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
    if (hydrate) root = hydrateRoot(target, tree(component, props, slot, onError, own), options);
    else {
      root = createRoot(target, options);
      root.render(tree(component, props, slot, onError, own));
    }
    return {
      update: (next) => root.render(tree(component, next, slot, onError, own)),
      // React refuses a synchronous unmount while it renders, which is when a React host disposes Fluixi.
      unmount: () => queueMicrotask(() => root.unmount()),
    };
  },
  // Loaded when first used, so a client bundle does not carry React's server renderer.
  async renderToString(component, props, _slots, id) {
    const { renderToString } = await import('react-dom/server');
    return renderToString(tree(component, props, undefined, () => {}), { identifierPrefix: id });
  },
};

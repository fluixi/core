import { createElement, Component, type ComponentType, type ReactElement, type ReactNode, version } from 'react';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import type { Renderer, Target } from '@fluixi/core/interop';
import { Slot } from './slot.js';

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
function tree(component: ComponentType<any>, props: object, slot: Node | undefined, onError: (error: unknown) => void): ReactElement {
  const element = createElement(component, props, slot ? createElement(Slot, { node: slot }) : undefined);
  return rootReportsErrors ? element : createElement(Catch, { onError }, element);
}

/** Renders React components inside a Fluixi tree, each in its own `<fluixi-boundary>`. */
export const reactRenderer: Renderer<ComponentType<any>> = {
  name: 'react',
  placement: 'element',
  mount(target: Target, component, props, { hydrate, slots, onError }) {
    if (!(target instanceof Element)) throw new Error('[fluixi] a React guest needs an element to mount in.');
    const options = rootReportsErrors ? ({ onUncaughtError: onError } as object) : undefined;
    const slot = slots.default;
    let root: Root;
    if (hydrate) root = hydrateRoot(target, tree(component, props, slot, onError), options);
    else {
      root = createRoot(target, options);
      root.render(tree(component, props, slot, onError));
    }
    return {
      update: (next) => root.render(tree(component, next, slot, onError)),
      // React refuses a synchronous unmount while it renders, which is when a React host disposes Fluixi.
      unmount: () => queueMicrotask(() => root.unmount()),
    };
  },
  // Loaded when first used, so a client bundle does not carry React's server renderer.
  async renderToString(component, props) {
    const { renderToString } = await import('react-dom/server');
    return renderToString(tree(component, props, undefined, () => {}));
  },
};

import { createElement, Component, type ComponentType, type ReactNode, version } from 'react';
import { createRoot, type Root } from 'react-dom/client';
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

/** Renders React components inside a Fluixi tree, each in its own `<fluixi-boundary>`. */
export const reactRenderer: Renderer<ComponentType<any>> = {
  name: 'react',
  placement: 'element',
  mount(target: Target, component, props, { slots, onError }) {
    if (!(target instanceof Element)) throw new Error('[fluixi] a React guest needs an element to mount in.');
    const root: Root = createRoot(target, rootReportsErrors ? ({ onUncaughtError: onError } as object) : undefined);
    const slot = slots.default;
    const render = (next: object) => {
      const element = createElement(component, next, slot ? createElement(Slot, { node: slot }) : undefined);
      root.render(rootReportsErrors ? element : createElement(Catch, { onError }, element));
    };
    render(props);
    return {
      update: render,
      // React refuses a synchronous unmount while it renders, which is when a React host disposes Fluixi.
      unmount: () => queueMicrotask(() => root.unmount()),
    };
  },
};

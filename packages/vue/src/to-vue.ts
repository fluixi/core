import { defineComponent, getCurrentInstance, h, onBeforeUnmount, onBeforeUpdate, onMounted, shallowRef, Teleport, type VNode } from 'vue';
import { BOUNDARY_TAG, type Container, propsBridge, styleBoundaries } from '@fluixi/core/interop';
import { mount } from '@fluixi/dom';
import { rangeEnd, rangeVNode } from './range.js';

export interface ToVueOptions {
  /** `auto` places the component's nodes among its Vue siblings; `boundary` wraps them in `<fluixi-boundary>`. */
  container?: Container;
}

type FluixiComponent<P> = (props: P) => unknown;

/**
 * A Fluixi component as a Vue component.
 *
 * With no container, the component's nodes sit between two comments in the parent element, and
 * Vue moves or removes them as one piece. Everything passed reaches the component as props:
 * attributes and `onX` listeners alike, each a getter that updates on its own. A function stays
 * the same function for the component's life and calls the latest one. The default slot
 * arrives as a node the component places through `props.children`.
 */
export function toVue<P extends object>(component: FluixiComponent<P>, options: ToVueOptions = {}) {
  const wrapped = options.container === 'boundary';

  return defineComponent({
    name: `Fluixi${component.name || 'Component'}`,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      const bridge = propsBridge<P>();
      const slot = typeof document === 'undefined' ? null : document.createElement(BOUNDARY_TAG);
      // Vue's attrs are not reactive: read them again before each update the parent causes.
      const read = () => {
        const next: Record<string, unknown> = { ...attrs };
        if (slots.default && slot) next.children = slot;
        return next;
      };
      bridge.write(read());
      onBeforeUpdate(() => bridge.write(read()));

      const instance = getCurrentInstance()!;
      const host = shallowRef<Element | null>(null);
      let dispose: (() => void) | undefined;
      onMounted(() => {
        styleBoundaries();
        const end = wrapped ? null : rangeEnd((instance.subTree.children as VNode[])[0]);
        const parent = wrapped ? host.value! : end!.parentNode!;
        dispose = mount(() => component(bridge.props), { parent, before: end });
      });
      onBeforeUnmount(() => dispose?.());

      return () => [
        wrapped ? h(BOUNDARY_TAG, { ref: host }) : rangeVNode(),
        slots.default && slot ? h(Teleport, { to: slot }, slots.default()) : null,
      ];
    },
  });
}

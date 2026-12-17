import { createApp, createSSRApp, h, shallowReactive, type Component } from 'vue';
import type { Renderer, Target } from '@fluixi/core/interop';
import { Slot } from './slot.js';

/** Renders Vue components inside a Fluixi tree, each as its own app in a `<fluixi-boundary>`. */
export const vueRenderer: Renderer<Component> = {
  name: 'vue',
  placement: 'element',
  mount(target: Target, component, props, { hydrate, slots, onError }) {
    if (!(target instanceof Element)) throw new Error('[fluixi] a Vue guest needs an element to mount in.');
    const state = shallowReactive<Record<string, unknown>>({ ...props });
    const node = slots.default;
    // An SSR app adopts the server's markup in the target instead of replacing it.
    const app = (hydrate ? createSSRApp : createApp)({
      render: () => h(component, state, node ? { default: () => h(Slot, { node }) } : undefined),
    });
    // Reached only by errors the guest's own onErrorCaptured hooks let through.
    app.config.errorHandler = (error) => onError(error);
    app.mount(target);
    return {
      update(next) {
        for (const key of Object.keys(state)) if (!(key in next)) delete state[key];
        Object.assign(state, next);
      },
      unmount: () => app.unmount(),
    };
  },
  // Loaded when first used, so a client bundle does not carry Vue's server renderer.
  async renderToString(component, props) {
    const { renderToString } = await import('vue/server-renderer');
    return renderToString(createSSRApp({ render: () => h(component, props) }));
  },
};

import { createApp, createSSRApp, h, shallowReactive, type Component } from 'vue';
import type { Renderer, Target } from '@fluixi/core/interop';
import { Slot } from './slot.js';
import { Catch, TeleportHost } from './teleport-host.js';

let guests = 0;

/**
 * Renders Vue components inside a Fluixi tree, each as its own app in a `<fluixi-boundary>`. One
 * inside the Fluixi children of another Vue app renders as a teleport of that app, so `inject`
 * finds what it provides.
 */
export const vueRenderer: Renderer<Component> = {
  name: 'vue',
  placement: 'element',
  createHost: () => new TeleportHost(),
  mount(target: Target, component, props, { hydrate, id, slots, onError, host, parent }) {
    if (!(target instanceof Element)) throw new Error('[fluixi] a Vue guest needs an element to mount in.');
    const state = shallowReactive<Record<string, unknown>>({ ...props });
    const node = slots.default;
    const own = host as TeleportHost | undefined;
    const render = () => h(component, state, node ? { default: () => h(Slot, { node, host: own }) } : undefined);
    const update = (next: Record<string, unknown>) => {
      for (const key of Object.keys(state)) if (!(key in next)) delete state[key];
      Object.assign(state, next);
    };
    if (parent instanceof TeleportHost) {
      const key = `fx${guests++}`;
      // The outer app renders it from scratch: a teleport does not adopt server markup.
      if (hydrate) target.textContent = '';
      parent.set(key, { target, render: () => h(Catch, { onError }, { default: render }) });
      return { update, unmount: () => parent.delete(key) };
    }
    // An SSR app adopts the server's markup in the target instead of replacing it.
    const app = (hydrate ? createSSRApp : createApp)({ render });
    // Reached only by errors the guest's own onErrorCaptured hooks let through.
    app.config.errorHandler = (error) => onError(error);
    app.config.idPrefix = id;
    app.mount(target);
    return { update, unmount: () => app.unmount() };
  },
  // Loaded when first used, so a client bundle does not carry Vue's server renderer.
  async renderToString(component, props, _slots, id) {
    const { renderToString } = await import('vue/server-renderer');
    const app = createSSRApp({ render: () => h(component, props) });
    app.config.idPrefix = id;
    return renderToString(app);
  },
};

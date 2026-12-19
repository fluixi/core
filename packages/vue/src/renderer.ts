import { createApp, createSSRApp, h, shallowReactive, type App, type Component } from 'vue';
import type { Renderer, Target } from '@fluixi/core/interop';
import { Slot } from './slot.js';
import { Catch, TeleportHost } from './teleport-host.js';

let guests = 0;

/** What `setupVueApps` runs on every app a guest creates. */
let appSetup: ((app: App) => void) | undefined;

/**
 * Runs for every Vue app a guest creates, on the server and in the browser, before it mounts or
 * renders: `app.use(vuetify)`, global components, `app.provide`. Guests nested in another's
 * Fluixi children belong to that app and are not apps of their own. Call it once, before any
 * guest renders; `@fluixi/start` calls it with `frameworks.vue.setup`.
 */
export function setupVueApps(setup: ((app: App) => void) | undefined): void {
  appSetup = setup;
}

/** Text the page wrote between the tags, as the default slot. */
function textSlot(children: unknown): { default: () => string } | undefined {
  return typeof children === 'string' ? { default: () => children } : undefined;
}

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
    const render = () => {
      const { children, ...rest } = state;
      return h(component, rest, node ? { default: () => h(Slot, { node, host: own }) } : textSlot(children));
    };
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
    appSetup?.(app);
    app.mount(target);
    return { update, unmount: () => app.unmount() };
  },
  // Loaded when first used, so a client bundle does not carry Vue's server renderer.
  async renderToString(component, props, _slots, id) {
    const { renderToString } = await import('vue/server-renderer');
    const { children, ...rest } = props as Record<string, unknown>;
    const app = createSSRApp({ render: () => h(component, rest, textSlot(children)) });
    app.config.idPrefix = id;
    appSetup?.(app);
    return renderToString(app);
  },
};

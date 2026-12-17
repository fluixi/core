import {
  defineComponent,
  getCurrentInstance,
  h,
  onBeforeUnmount,
  onBeforeUpdate,
  onMounted,
  shallowRef,
  Teleport,
  useId,
  type VNode,
} from 'vue';
import {
  BOUNDARY_TAG,
  type Container,
  type HydrateTrigger,
  propsBridge,
  renderForHost,
  SERVER_RENDERED_ATTRIBUTE,
  styleBoundaries,
  whenTriggered,
} from '@fluixi/core/interop';
import { hydrate, isServer, mount } from '@fluixi/dom';
import { rangeEnd, rangeVNode } from './range.js';

export interface ToVueOptions {
  /** `auto` places the component's nodes among its Vue siblings; `boundary` wraps them in `<fluixi-boundary>`. */
  container?: Container;
  /** When a server-rendered component hydrates: `load`, `idle` (the default) or `visible`. */
  hydrate?: HydrateTrigger;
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
 *
 * In a Vue server render the component renders in a `<fluixi-boundary>`. The server entry calls
 * `installServerRenderer()` from `@fluixi/dom/server` once. The client hydrates that markup when
 * `options.hydrate` fires. A component with a default slot renders on the client only, for now.
 */
export function toVue<P extends object>(component: FluixiComponent<P>, options: ToVueOptions = {}) {
  return defineComponent({
    name: `Fluixi${component.name || 'Component'}`,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      const instance = getCurrentInstance()!;
      const id = useId();
      // On the server, or hydrating what it sent: Vue has set the vnode's node before setup.
      const fromServer = isServer() || instance.vnode.el != null;
      const wrapped = fromServer || options.container === 'boundary';
      const bridge = propsBridge<P>();
      const slot = isServer() ? null : document.createElement(BOUNDARY_TAG);
      // Vue's attrs are not reactive: read them again before each update the parent causes.
      const read = () => {
        const next: Record<string, unknown> = { ...attrs };
        if (slots.default && slot) next.children = slot;
        return next;
      };
      bridge.write(read());
      onBeforeUpdate(() => bridge.write(read()));

      const host = shallowRef<Element | null>(null);
      // The server sent no slot content: hydration must not meet the teleport that carries it.
      const teleport = shallowRef(!fromServer);
      let dispose: (() => void) | undefined;
      let cancel: (() => void) | undefined;
      onMounted(() => {
        styleBoundaries();
        teleport.value = true;
        const code = () => component(bridge.props);
        const el = host.value;
        if (el?.hasAttribute(SERVER_RENDERED_ATTRIBUTE)) {
          el.removeAttribute(SERVER_RENDERED_ATTRIBUTE);
          cancel = whenTriggered(options.hydrate ?? 'idle', el, () => {
            // Its own resource ids: the page's server data belongs to the page's root.
            dispose = hydrate(code, el, { resourceNamespace: `fx-vue${id}`, scope: true });
          });
        } else if (el) {
          dispose = mount(code, { parent: el });
        } else {
          const end = rangeEnd((instance.subTree.children as VNode[])[0]);
          dispose = mount(code, { parent: end.parentNode!, before: end });
        }
      });
      onBeforeUnmount(() => {
        cancel?.();
        dispose?.();
      });

      return () => {
        let anchor: VNode;
        if (!wrapped) anchor = rangeVNode();
        else if (isServer()) {
          const html = slots.default ? undefined : renderForHost('Vue', () => component(bridge.props));
          anchor = h(BOUNDARY_TAG, {
            style: 'display:contents',
            ...(html === undefined ? {} : { [SERVER_RENDERED_ATTRIBUTE]: '', innerHTML: html }),
          });
        } else {
          // No children and no innerHTML: Vue then leaves the server's content to Fluixi.
          anchor = h(BOUNDARY_TAG, { ref: host, style: 'display:contents' });
        }
        return [anchor, slots.default && slot && teleport.value ? h(Teleport, { to: slot }, slots.default()) : null];
      };
    },
  });
}

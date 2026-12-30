import {
  createStaticVNode,
  defineComponent,
  getCurrentInstance,
  inject,
  h,
  onBeforeUnmount,
  onBeforeUpdate,
  onMounted,
  provide,
  shallowRef,
  Teleport,
  useId,
  type InjectionKey,
  type VNode,
} from 'vue';
import {
  BOUNDARY_TAG,
  createServerSlot,
  createSlot,
  ChildrenScope,
  type Container,
  type HydrateTrigger,
  propsBridge,
  renderForHost,
  SERVER_RENDERED_ATTRIBUTE,
  serverOwner,
  SLOT_ATTRIBUTE,
  splitAtSlot,
  styleBoundaries,
  underOwner,
  whenTriggered,
  withGuestHost,
} from '@fluixi/core/interop';
import { FOREIGN_ATTRIBUTE, hydrate, hydrateRange, isServer, mount, scopeEvents } from '@fluixi/dom';
import { TeleportHost } from './teleport-host.js';
import { vueRenderer } from './renderer.js';
import { hydratingRangeVNode, opensRange, rangeEnd, rangeVNode, serverRangeAround, serverRangeVNode } from './range.js';

export interface ToVueOptions {
  /** `auto` places the component's nodes among its Vue siblings; `boundary` wraps them in `<fluixi-boundary>`. */
  container?: Container;
  /** When a server-rendered component hydrates: `load` (the default), `idle` or `visible`. */
  hydrate?: HydrateTrigger;
}

type FluixiComponent<P> = (props: P) => unknown;

/**
 * A component's props, read from its type: inferring them from the argument fails for a generic
 * component, whose type parameters then fall to their constraints here.
 */
type PropsOf<C> = C extends (props: infer P extends object) => unknown ? P : object;

/** The scope of the Fluixi component whose Vue slot this is. */
const SCOPE: InjectionKey<ChildrenScope> = Symbol('fluixi children scope');

/**
 * A Fluixi component as a Vue component.
 *
 * With no container, the component's nodes sit between two comments in the parent element, and
 * Vue moves or removes them as one piece. Everything passed reaches the component as props:
 * attributes and `onX` listeners alike, each a getter that updates on its own. A function stays
 * the same function for the component's life and calls the latest one. The default slot
 * arrives as a node the component places through `props.children`.
 *
 * In a Vue server render the component's markup goes out among its Vue siblings too, opened by a
 * `<template data-fx>` and closed by a comment. The server entry calls `installServerRenderer()`
 * from `@fluixi/dom/server` once. The client hydrates that markup when `options.hydrate` fires.
 *
 * The default slot renders on the server too, with Vue's context, inside the Fluixi markup.
 * Until the component hydrates, the slot shows the server's HTML; then Vue renders it where it
 * stands.
 */
export function toVue<C extends FluixiComponent<any>>(component: C, options: ToVueOptions = {}) {
  type P = PropsOf<C>;
  return defineComponent({
    name: `Fluixi${component.name || 'Component'}`,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      const instance = getCurrentInstance()!;
      const id = useId();
      // On the server, or hydrating what it sent: Vue has set the vnode's node before setup.
      const fromServer = isServer() || instance.vnode.el != null;
      const wrapped = options.container === 'boundary';
      // The fragment's opening comment, then the range the server sent.
      const open = !wrapped && !isServer() ? (instance.vnode.el as Node | null)?.nextSibling ?? null : null;
      const hydrating = opensRange(open) ? hydratingRangeVNode(open) : null;
      // Where the component reads its Vue slot: Fluixi components in it mount there.
      const scope = new ChildrenScope();
      const outer = inject(SCOPE, null);
      provide(SCOPE, scope);
      const bridge = propsBridge<P>(scope);
      // Vue components the Fluixi one renders join this app here, under what it provides.
      const guests = new TeleportHost();
      const slot = isServer() ? null : createSlot();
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
      let unwatch: (() => void) | undefined;
      const stop = () => {
        cancel?.();
        dispose?.();
        cancel = dispose = undefined;
      };
      onMounted(() => {
        styleBoundaries();
        teleport.value = true;
        const code = withGuestHost(vueRenderer, guests, () => component(bridge.props));
        const place = () => {
          const el = host.value;
          if (el?.hasAttribute(SERVER_RENDERED_ATTRIBUTE)) {
            el.removeAttribute(SERVER_RENDERED_ATTRIBUTE);
            const server = slot ? ownSlot([...el.childNodes]) : undefined;
            cancel = whenTriggered(options.hydrate ?? 'load', el, () => {
              // The client's slot, which the teleport fills, takes the server's place.
              if (server && slot) server.replaceWith(slot);
              // Its own resource ids: the page's server data belongs to the page's root.
              const remove = hydrate(code, el, { resourceNamespace: `fx-vue${id}` });
              const release = scopeEvents(el);
              dispose = () => {
                remove();
                release();
              };
            });
          } else if (el) {
            dispose = mount(code, { parent: el });
          } else {
            const range = (instance.subTree.children as VNode[])[0];
            const start = range.el as Node;
            const end = rangeEnd(range);
            if (opensRange(start) && start.hasAttribute(SERVER_RENDERED_ATTRIBUTE)) {
              start.removeAttribute(SERVER_RENDERED_ATTRIBUTE);
              const nodes: Node[] = [];
              for (let node = start.nextSibling; node && node !== end; node = node.nextSibling) nodes.push(node);
              const server = slot ? ownSlot(nodes) : undefined;
              cancel = whenTriggered(options.hydrate ?? 'load', nodes, () => {
                if (server && slot) server.replaceWith(slot);
                dispose = hydrateRange(code, { start, end, resourceNamespace: `fx-vue${id}` });
              });
            } else dispose = mount(code, { parent: end.parentNode!, before: end });
          }
        };
        // Inside another Fluixi component's Vue slot: mount once it reads it, under it.
        unwatch = outer ? outer.watch((owner) => (stop(), underOwner(owner, place))) : (place(), undefined);
      });
      onBeforeUnmount(() => {
        unwatch?.();
        stop();
      });

      // The markup, with an empty slot where the component places the default slot, if it has one.
      const serverHtml = () =>
        renderForHost('Vue', () =>
          underOwner(serverOwner(outer, !!slots.default), () => {
            if (slots.default) bridge.write({ ...read(), children: createServerSlot() });
            return component(bridge.props);
          }),
        );
      // On the server, Vue renders the default slot into the markup's slot: the halves go around it.
      const serverAnchor = (): VNode[] => {
        const markup = serverHtml();
        const parts = markup !== undefined && slots.default ? splitAtSlot(markup) : undefined;
        const inner = parts ? slots.default!() : [];
        if (!wrapped) {
          if (!parts) return [serverRangeVNode(markup)];
          const [open, close] = serverRangeAround(parts.before, parts.after);
          return [open, ...inner, close];
        }
        const own = { style: 'display:contents', ...(markup === undefined ? {} : { [SERVER_RENDERED_ATTRIBUTE]: '' }) };
        if (!parts) return [h(BOUNDARY_TAG, markup === undefined ? own : { ...own, innerHTML: markup })];
        return [h(BOUNDARY_TAG, own, [createStaticVNode(parts.before, 1), ...inner, createStaticVNode(parts.after, 1)])];
      };

      return () => {
        let anchor: VNode[];
        if (isServer()) anchor = serverAnchor();
        else if (!wrapped) anchor = [hydrating ?? rangeVNode()];
        // No children and no innerHTML: Vue then leaves the server's content to Fluixi.
        else anchor = [h(BOUNDARY_TAG, { ref: host, style: 'display:contents' })];
        return [...anchor, slots.default && slot && teleport.value ? h(Teleport, { to: slot }, slots.default()) : null, ...guests.render()];
      };
    },
  });
}

/**
 * The slot the server rendered for this component's default slot, among its top nodes: not one
 * inside another slot, nor inside a guest's markup, which belong to components within.
 */
function ownSlot(roots: readonly Node[]): Element | undefined {
  const other = `[${SLOT_ATTRIBUTE}], ${BOUNDARY_TAG}[${FOREIGN_ATTRIBUTE}]`;
  for (const root of roots) {
    if (root.nodeType !== 1) continue;
    const top = root as Element;
    const found = top.matches(`[${SLOT_ATTRIBUTE}]`) ? [top] : [...top.querySelectorAll(`[${SLOT_ATTRIBUTE}]`)];
    for (const slot of found) {
      let nested = false;
      for (let at = slot.parentElement; at && !nested && at !== top.parentElement; at = at.parentElement) nested = at.matches(other);
      if (!nested) return slot;
    }
  }
  return undefined;
}

import { createNativeElement, FOREIGN_ATTRIBUTE, insert, isHydrating, isServer, spread } from '@fluixi/dom';
import { batch, effect, onCleanup, signal, untrack, type SignalHandle } from '@fluixi/reactive';
import { onMount } from '../render/component.js';

/** The element a boundary renders when the guest needs one, and the one that carries slots. */
export const BOUNDARY_TAG = 'fluixi-boundary';

/** How a guest framework is placed: between nodes of a shared parent, or in its own element. */
export const PLACEMENTS = ['range', 'element'] as const;
export type Placement = (typeof PLACEMENTS)[number];

/** `auto` uses no element when the guest can do without; `boundary` always renders one. */
export const CONTAINERS = ['auto', 'boundary'] as const;
export type Container = (typeof CONTAINERS)[number];

/** When a server-rendered boundary hydrates. */
export const HYDRATE_TRIGGERS = ['load', 'idle', 'visible'] as const;
export type HydrateTrigger = (typeof HYDRATE_TRIGGERS)[number];

/** Where a guest mounts: its own element, or before `before` in a parent it shares. */
export type Target = Element | { parent: Node; before: Node | null };

/** Children passed through the boundary: a node the guest places where its children go. */
export interface Slots {
  default?: Node;
}

export interface MountOptions {
  /** Adopt the server HTML in the target instead of rendering into it. */
  hydrate: boolean;
  slots: Slots;
  /** Errors the guest cannot handle itself; they reach the host's nearest ErrorBoundary. */
  onError(error: unknown): void;
}

export interface Mounted {
  update(props: object): void;
  /** Called once. An adapter may defer the work, as React's must during its own commit. */
  unmount(): void;
}

/** What a framework provides to be hosted by Fluixi. */
export interface Renderer<C = unknown> {
  /** Shown in devtools and errors: 'react', 'vue'. */
  name: string;
  placement: Placement;
  mount(target: Target, component: C, props: object, options: MountOptions): Mounted;
  /** Present when the framework can render on the server. */
  renderToString?(component: C, props: object, slots: Slots): string | Promise<string>;
}

export interface BoundaryOptions {
  hydrate?: HydrateTrigger;
  container?: Container;
}

/** Props for a Fluixi guest, written by a host that passes plain objects on each render. */
export interface PropsBridge<P extends object = Record<string, unknown>> {
  /** One getter per key, each backed by its own signal; kept when the host drops the key. */
  readonly props: P;
  /** The host's latest props. Keys it stopped passing become `undefined`. */
  write(next: Record<string, unknown>): void;
}

/**
 * The props a Fluixi component receives from another framework.
 *
 * Values pass as they are, never wrapped or copied. A function prop reaches the component as
 * one stable forwarder that calls the host's latest function, because compiled Fluixi binds
 * handlers once.
 */
export function propsBridge<P extends object = Record<string, unknown>>(): PropsBridge<P> {
  const values = new Map<string, SignalHandle<unknown>>();
  const latest = new Map<string, (...args: unknown[]) => unknown>();
  const forwarders = new Map<string, (...args: unknown[]) => unknown>();
  const props = {} as P;

  function forwarder(key: string) {
    let forward = forwarders.get(key);
    if (!forward) {
      forward = (...args) => latest.get(key)?.(...args);
      forwarders.set(key, forward);
    }
    return forward;
  }

  function write(next: Record<string, unknown>): void {
    batch(() => {
      for (const key of Object.keys(next)) {
        let value = next[key];
        if (typeof value === 'function') {
          latest.set(key, value as (...args: unknown[]) => unknown);
          value = forwarder(key);
        } else {
          latest.delete(key);
        }
        const current = values.get(key);
        if (current) current.set(() => value);
        else {
          const handle = signal<unknown>(value);
          values.set(key, handle);
          Object.defineProperty(props, key, { enumerable: true, configurable: true, get: handle });
        }
      }
      for (const [key, handle] of values) if (!(key in next)) handle.set(undefined);
    });
  }

  return { props, write };
}

let styled = false;

/**
 * Defines `fluixi-boundary` and gives it `display: contents` at zero specificity, so it lays out
 * as its children would and an app can still change it. Runs once; adapters call it before they
 * put one in the page.
 */
export function styleBoundaries(): void {
  if (styled || typeof document === 'undefined') return;
  styled = true;
  if (!customElements.get(BOUNDARY_TAG)) customElements.define(BOUNDARY_TAG, class extends HTMLElement {});
  const rule = `:where(${BOUNDARY_TAG}) { display: contents; }`;
  if ('adoptedStyleSheets' in document && typeof CSSStyleSheet.prototype.replaceSync === 'function') {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(rule);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  } else {
    const style = document.createElement('style');
    style.textContent = rule;
    document.head.append(style);
  }
}

function hostElement(): Element {
  const host = createNativeElement(BOUNDARY_TAG) as Element;
  spread({ element: host, props: { [FOREIGN_ATTRIBUTE]: '' } });
  return host;
}

/** Every prop but `children`, read so the calling effect tracks each one. */
function readProps(props: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(props)) if (key !== 'children') out[key] = props[key];
  return out;
}

/**
 * A component of another framework as a Fluixi component.
 *
 * The guest mounts once, after the boundary is in the page, and gets every later prop change
 * as one `update`. Children are rendered by Fluixi into a slot node the guest places. Disposing
 * the boundary unmounts the guest once; updates after that are dropped. An error the guest
 * reports through `onError` reaches the nearest `ErrorBoundary` around the boundary.
 */
export function boundary<C, P extends object = Record<string, unknown>>(
  renderer: Renderer<C>,
  component: C,
  options: BoundaryOptions = {},
): (props: P & { children?: unknown }) => Node {
  return (props) => {
    const all = props as Record<string, unknown>;
    // A server render and the hydration that follows always use the element, so both agree.
    const range = renderer.placement === 'range' && options.container !== 'boundary' && !isServer() && !isHydrating();
    const node: Node = range ? document.createComment(BOUNDARY_TAG) : hostElement();
    if (isServer()) return node;
    styleBoundaries();

    const slots: Slots = {};
    if ('children' in all) {
      const slot = document.createElement(BOUNDARY_TAG);
      insert(slot, () => all.children as never);
      slots.default = slot;
    }

    const failure = signal<{ error: unknown } | undefined>(undefined);
    effect(() => {
      const failed = failure();
      if (failed) throw failed.error;
    });

    let mounted: Mounted | undefined;
    let first = true;
    onMount(() => {
      const target: Target = range ? { parent: node.parentNode!, before: node } : (node as Element);
      mounted = renderer.mount(target, component, untrack(() => readProps(all)), {
        hydrate: false,
        slots,
        onError: (error) => failure.set({ error }),
      });
    });
    effect(() => {
      const next = readProps(all);
      if (first) { first = false; return; }
      if (mounted) untrack(() => mounted!.update(next));
    });
    onCleanup(() => {
      const done = mounted;
      mounted = undefined;
      done?.unmount();
    });
    return node;
  };
}

import { createNativeElement, FOREIGN_ATTRIBUTE, type ComponentChild, getServerRender, getServerRenderForHost, insert, isHydrating, isServer, runWithoutHydration, scopeEvents, spread, waitForServer } from '@fluixi/dom';
import { batch, effect, onCleanup, signal, untrack, type SignalHandle } from '@fluixi/reactive';
import { createChildOwner, createContext as createReactiveContext, disposeScope, getOwner, readChildren, runWithOwner, type Owner } from '@fluixi/reactive/signal';
import { onMount } from '../render/component.js';
import { useContext } from '../context/context.js';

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
  /** From `createHost`: where guests of this framework inside this one's children render. */
  host?: unknown;
  /**
   * The host of the nearest enclosing tree of the same framework, a boundary's or one that
   * `withGuestHost` named. The guest renders into that tree, so it reads that tree's context.
   */
  parent?: unknown;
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
  /**
   * A place in one guest's tree where guests nested in its children render, made before it
   * mounts: the nested ones mount first. Without it each guest is a tree of its own.
   */
  createHost?(): unknown;
}

/** The hosts of the enclosing guest trees, by renderer. */
const GUEST_HOSTS = createReactiveContext<ReadonlyMap<Renderer<any>, unknown> | undefined>(undefined, 'guest hosts');

/**
 * `code` with `host` as the tree its `renderer`'s guests below render into: an adapter that
 * hosts Fluixi in a tree of that framework wraps the Fluixi code it mounts with this.
 */
export function withGuestHost<T>(renderer: Renderer<any>, host: unknown, code: () => T): () => T {
  return () => runWithOwner(guestOwner(renderer, host), code);
}

function enclosingHosts(): ReadonlyMap<Renderer<any>, unknown> | undefined {
  return useContext({ id: GUEST_HOSTS.id, defaultValue: undefined });
}

/** An owner below the current one that provides `host` for `renderer`. */
function guestOwner(renderer: Renderer<any>, host: unknown): Owner {
  const owner = createChildOwner(getOwner()) as Owner & { contexts: Map<symbol, unknown> | null };
  (owner.contexts ??= new Map()).set(GUEST_HOSTS.id, new Map(enclosingHosts() ?? []).set(renderer, host));
  return owner;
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
export function propsBridge<P extends object = Record<string, unknown>>(scope?: ChildrenScope): PropsBridge<P> {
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
          const get = key === 'children' && scope ? () => (scope.read(), handle()) : handle;
          Object.defineProperty(props, key, { enumerable: true, configurable: true, get });
        }
      }
      for (const [key, handle] of values) if (!(key in next)) handle.set(undefined);
    });
  }

  return { props, write };
}

/**
 * Where a Fluixi component hosted by another framework reads the children that framework passes
 * it: the Fluixi owner of that read, under whatever context the component provides there. A
 * Fluixi component the host renders among those children mounts under it, so `Tab` finds its
 * `Tabs`. Read again under another owner (content shown again), the nested ones move there.
 */
export class ChildrenScope {
  private owner: Owner | null | undefined;
  private readonly listeners = new Set<(owner: Owner | null) => void>();

  /** The children were read, under the current owner. */
  read(): void {
    const owner = getOwner();
    if (owner === this.owner) return;
    this.owner = owner;
    for (const listener of [...this.listeners]) listener(owner);
  }

  /** Calls `start` with the owner once the children are read, and again for each new owner. */
  watch(start: (owner: Owner | null) => void): () => void {
    this.listeners.add(start);
    if (this.owner !== undefined) start(this.owner);
    return () => void this.listeners.delete(start);
  }
}

/** Runs `code` under `owner`, so it reads the context there. */
export function underOwner<T>(owner: Owner | null, code: () => T): T {
  return owner ? runWithOwner(owner, code) : code();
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

/** Set on a boundary the server rendered, so the client hydrates it instead of rendering again. */
export const SERVER_RENDERED_ATTRIBUTE = 'data-fx-ssr';

/** Marks the boundary a guest places its children in, on the server and in the browser. */
export const SLOT_ATTRIBUTE = 'data-fx-slot';

/**
 * The element a component's children render into across a framework boundary. Marked, so a
 * stylesheet can tell it from the boundary around one part.
 */
export function createSlot(): HTMLElement {
  const slot = document.createElement(BOUNDARY_TAG);
  slot.setAttribute(SLOT_ATTRIBUTE, '');
  return slot;
}

/** The empty slot a component's children go into in its server markup, where the host fills it. */
export function createServerSlot(): Element {
  const slot = createNativeElement(BOUNDARY_TAG) as Element;
  spread({ element: slot, props: { [SLOT_ATTRIBUTE]: '' } });
  return slot;
}

/** Splits server markup around the empty slot where the component placed its children. */
export function splitAtSlot(html: string): { before: string; after: string } | undefined {
  const open = new RegExp(`<${BOUNDARY_TAG}[^>]*\\s${SLOT_ATTRIBUTE}(?:=""|\\b)[^>]*>`).exec(html);
  if (!open) return undefined;
  const at = open.index + open[0].length;
  if (!html.startsWith(`</${BOUNDARY_TAG}>`, at)) return undefined;
  return { before: html.slice(0, at), after: html.slice(at) };
}

/**
 * How long a component's server state outlives its markup, so the host can render the children
 * that read it. Neither React nor Vue says when a request's render is over; children render after
 * the component's own markup, a suspended React child after the shell, well within this.
 */
const KEEP_FOR_CHILDREN_MS = 60_000;

/**
 * The owner a component renders under on the server. A component among another one's children
 * goes below that one's owner, so it reads the context there and goes when it goes. A component
 * with children of its own keeps its state past the end of its string render, for those children.
 */
export function serverOwner(outer: ChildrenScope | null, hasChildren: boolean): Owner | null {
  let parent: Owner | null = null;
  outer?.watch((at) => (parent = at))();
  if (parent) return createChildOwner(parent);
  if (!hasChildren) return null;
  const owner = createChildOwner(null);
  const timer = setTimeout(() => disposeScope(owner), KEEP_FOR_CHILDREN_MS);
  (timer as { unref?: () => void }).unref?.();
  return owner;
}

/**
 * Calls `start` when `trigger` fires for `host`, and returns the cancel. `visible` watches the
 * host's element children, or the elements of a range: a `display: contents` host has no box to
 * intersect.
 */
export function whenTriggered(trigger: HydrateTrigger, host: Element | readonly Node[], start: () => void): () => void {
  if (trigger === 'idle') {
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(start);
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(start, 1);
    return () => clearTimeout(id);
  }
  const nodes = Array.isArray(host) ? (host as readonly Node[]) : [...(host as Element).children];
  const boxes = trigger === 'visible' && typeof IntersectionObserver === 'function' ? nodes.filter((node): node is Element => node.nodeType === 1) : [];
  if (!boxes.length) {
    start();
    return () => {};
  }
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    start();
  });
  for (const box of boxes) observer.observe(box);
  return () => observer.disconnect();
}

let warnedNoRenderer = false;

/**
 * A Fluixi component's markup, for another framework rendering it on the server. Undefined when
 * the server entry never installed Fluixi's renderer: the component then renders on the client.
 */
export function renderForHost(host: string, code: () => unknown): string | undefined {
  const render = getServerRender();
  if (render) return render(code);
  if (!warnedNoRenderer && (typeof process === 'undefined' || process.env?.NODE_ENV !== 'production')) {
    warnedNoRenderer = true;
    console.warn(
      `[fluixi] ${host} rendered a Fluixi component on the server before installServerRenderer() from ` +
        '@fluixi/dom/server ran; it renders on the client.',
    );
  }
  return undefined;
}

/**
 * `renderForHost` for a host that can wait (React streaming with Suspense): a promise instead of
 * a string when a guest framework inside the component renders asynchronously, settled with the
 * complete markup.
 */
export function renderForHostAsync(host: string, code: () => unknown): string | Promise<string> | undefined {
  const render = getServerRenderForHost();
  return render ? render(code) : renderForHost(host, code);
}

/**
 * The guest's markup in the boundary element, on the server. An async renderer holds the async
 * render until its HTML is in; a sync `renderToString` cannot wait, so there the boundary goes
 * out empty and renders on the client.
 */
function renderOnServer<C>(renderer: Renderer<C>, component: C, props: object, host: Element): void {
  const fill = (html: string) => {
    (host as unknown as { innerHTML: string }).innerHTML = html;
    // Until the client's stylesheet takes over: it is in no stylesheet the page has yet.
    spread({ element: host, props: { [SERVER_RENDERED_ATTRIBUTE]: '', style: 'display:contents' } });
  };
  const out = renderer.renderToString!(component, props, {});
  if (typeof out === 'string') fill(out);
  else {
    waitForServer(
      out.then(fill, (error) => {
        // The boundary goes out empty and the client renders the guest instead.
        console.error(`[fluixi] the ${renderer.name} server render failed; it renders on the client.`, error);
      }),
    );
  }
}

/**
 * The props a boundary takes: the guest's own, with `children` as Fluixi children. The guest's
 * `children` type (`ReactNode`, a slot) describes what it receives after conversion, not what a
 * Fluixi page passes. Distributed over a union of prop shapes so each keeps its own fields.
 */
export type HostProps<P> = P extends unknown ? Omit<P, 'children'> & { children?: ComponentChild } : never;

/**
 * A component of another framework as a Fluixi component.
 *
 * The guest mounts once, after the boundary is in the page, and gets every later prop change
 * as one `update`. Children are rendered by Fluixi into a slot node the guest places. Disposing
 * the boundary unmounts the guest once; updates after that are dropped. An error the guest
 * reports through `onError` reaches the nearest `ErrorBoundary` around the boundary.
 *
 * When the renderer can render on the server, the server sends the guest's markup and the client
 * hydrates it when `options.hydrate` fires: `load`, `idle` (the default) or `visible`. Its props
 * must then render the same markup on both sides. A boundary with children renders on the client
 * only, for now.
 */
export function boundary<C, P extends object = Record<string, unknown>>(
  renderer: Renderer<C>,
  component: C,
  options: BoundaryOptions = {},
): (props: HostProps<P>) => Node {
  return (props) => {
    const all = props as Record<string, unknown>;
    // A server render and the hydration that follows always use the element, so both agree.
    const range = renderer.placement === 'range' && options.container !== 'boundary' && !isServer() && !isHydrating();
    const node: Node = range ? document.createComment(BOUNDARY_TAG) : hostElement();
    if (isServer()) {
      if (renderer.renderToString && !('children' in all)) {
        renderOnServer(renderer, component, untrack(() => readProps(all)), node as Element);
      }
      return node;
    }
    // Adopted from the server's markup, which the guest takes over instead of rendering anew.
    const adopt = !range && isHydrating() && (node as Element).hasAttribute(SERVER_RENDERED_ATTRIBUTE);
    styleBoundaries();
    if (adopt) (node as Element).removeAttribute('style');

    const parent = enclosingHosts()?.get(renderer);
    const host = 'children' in all ? renderer.createHost?.() : undefined;
    const slots: Slots = {};
    if ('children' in all) {
      const slot = createSlot();
      // Read through `readChildren`: read inside the insert, they were built again each time
      // what they rendered changed, an ErrorBoundary showing its fallback too.
      const place = () => insert(slot, readChildren(() => all.children) as never);
      // The server never renders a boundary's children: built here while the page hydrates, they
      // would claim server nodes and hydration keys that belong to what follows the boundary.
      runWithoutHydration(host === undefined ? place : withGuestHost(renderer, host, place));
      // The guest places the slot inside its own DOM, often in a portal, where its listeners
      // run first and some stop clicks from reaching the document (Headless UI's DialogPanel).
      onCleanup(scopeEvents(slot));
      slots.default = slot;
    }

    const failure = signal<{ error: unknown } | undefined>(undefined);
    effect(() => {
      const failed = failure();
      if (failed) throw failed.error;
    });

    let mounted: Mounted | undefined;
    let disposed = false;
    let cancel = () => {};
    let first = true;
    const start = () => {
      if (disposed) return;
      const target: Target = range ? { parent: node.parentNode!, before: node } : (node as Element);
      // The latest props: they may have changed while the trigger waited.
      mounted = renderer.mount(target, component, untrack(() => readProps(all)), {
        hydrate: adopt,
        slots,
        onError: (error) => failure.set({ error }),
        host,
        parent,
      });
    };
    onMount(() => {
      if (adopt) cancel = whenTriggered(options.hydrate ?? 'idle', node as Element, start);
      else start();
    });
    effect(() => {
      const next = readProps(all);
      if (first) { first = false; return; }
      if (mounted) untrack(() => mounted!.update(next));
    });
    onCleanup(() => {
      disposed = true;
      cancel();
      const done = mounted;
      mounted = undefined;
      done?.unmount();
    });
    return node;
  };
}

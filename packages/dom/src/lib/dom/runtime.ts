/**
 * Creating elements and putting them on the page: native elements, `use:` directives, refs,
 * portals, `render`, and `bindPair` for two-way bindings.
 *
 * The rest of the runtime sits beside this file: templates and holes in `template.ts`, inserting
 * and reconciling children in `insert.ts`, properties, attributes, classes, styles and `spread`
 * in `props.ts`, delegated events in `events.ts`, `mergeProps` and `splitProps` in
 * `merge-props.ts`. What they share is in `internal.ts`, which the package does not export.
 */
import { hydrationKeys, HYDRATION_KEY, hydration, getHydrationWalker, HOLE_TAG, runWithoutHydration } from './hydration-state.js';
import { isServer, getServerNodes, isDomNode } from './server/host.js';
import { SVG_NAMESPACE } from '@utilsbi/html';
import { isDevelopment } from './dev-env.js';
import { reportReactiveDirective, readChildren, batch, createRenderEffect, onCleanup, createRoot, isSignal, untrack } from '@fluixi/reactive/signal';
import { stampVersions, warnOnVersionSkew, VERSION_ATTRIBUTE } from './versions.js';
import { located } from './internal.js';
import { insert } from './insert.js';
import { scopeEvents } from './events.js';
declare const __FLUIXI_SERVER__: boolean | undefined;
declare const __DEV__: boolean | undefined;

/**
 * Create an element, or adopt the server's during hydration.
 *
 * One of the calls the compiler emits, so its three modes are the whole of how a
 * template becomes DOM. Server rendering routes to the realm's node factory and returns
 * a string-serializable stand-in rather than a real element. Hydration asks the walker
 * for the next element the server wrote and reuses it. Otherwise it creates one.
 *
 * `at` is a dev-only source position, stamped onto the node for devtools. A production
 * build passes none and carries no marker.
 */
export function createNativeElement(
  tag: string,
  isSVG = false,
  at?: { file: string; line: number; column: number },
): Element {
  // Null unless a server render or `hydrate()` loaded the keys: a page that only renders here.
  const keys = hydrationKeys();
  const key = keys ? keys.next() : null;
  if ((typeof __FLUIXI_SERVER__ !== 'undefined' ? __FLUIXI_SERVER__ : isServer())) {
    const node = getServerNodes().createElement(tag, isSVG) as unknown as Element;
    if (key) node.setAttribute(HYDRATION_KEY, key);
    return node;
  }
  if (hydration.active) {
    const claimed = keys ? keys.claim(key, tag) : null;
    if (claimed) {
      getHydrationWalker()?.enterElement(claimed);
      if (tag.includes('-')) keys?.handOwner(claimed);
      return at ? located(claimed, at) : claimed;
    }
    const node = getHydrationWalker()?.hydrateElement(tag);
    if (node) {
      if (tag.includes('-')) keys?.handOwner(node);
      return at ? located(node, at) : node;
    }
  }
  return located(
    isSVG ? document.createElementNS(SVG_NAMESPACE, tag) : document.createElement(tag),
    at,
  );
}

export function applyUse(element: Element, value: any): void {
  const call = (dir: any, accessor?: any) => {
    if (typeof dir !== 'function') return;
    // Named so a watcher can tell one directive from another. Nothing else reads it.
    if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveDirective(element, 'use', dir.name || 'use', accessor);
    dir(element, accessor ?? (() => undefined));
  };
  if (typeof value === 'function') { call(value); return; }
  if (!Array.isArray(value)) return;
  // A single [fn, accessor] pair, or an array of such pairs.
  if (typeof value[0] === 'function') { call(value[0], value[1]); return; }
  for (const pair of value) {
    if (Array.isArray(pair)) call(pair[0], pair[1]);
    else call(pair);
  }
}

// Refs

/**
 * Hand an element to its ref: call a function, fill a `{ current }` object, or, for
 * `ref={el}` on a variable, assign it through `assign`, which the compiler passes when the
 * expression can be assigned.
 */
export function handleRef(ref: any, element: Element, assign?: (element: Element) => void): void {
  if (!ref) {
    assign?.(element);
    return;
  }
  // Which variable ends up holding the element is the question a ref raises, and only the
  // compiler's mark on the value can answer it.
  // The compiler's mark names the variable it is stored in; a function's own name is the
  // next best thing.
  const held = (ref as Record<string, { name?: string }>)[HOLE_TAG]?.name;
  if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveDirective(
    element,
    'ref',
    held || (typeof ref === 'function' ? ref.name || 'ref' : 'ref'),
    ref,
  );

  // Swapped-argument guard
  if (isDomNode(ref)) {
    const actualRef = element as unknown as any;
    const actualElement = ref as unknown as Element;
    if (!actualRef) return;
    if (typeof actualRef === 'function') actualRef(actualElement);
    else if (typeof actualRef === 'object' && 'current' in actualRef) actualRef.current = actualElement;
    return;
  }

  if (typeof ref === 'function') ref(element);
  else if (typeof ref === 'object' && 'current' in ref) ref.current = element;
  else assign?.(element);
}

// Portal

export function createPortal(children: any, element: any, props?: any) {
  // 1. Define the target (default to document.body)
  const container = element || document.body;

  // 2. Use the 'children' helper to resolve the reactive content
  // This ensures that if children are a function or signal, they are tracked.
  const resolved = readChildren(() => children);
  const cleanups: any[] = [];

  batch(()=>{
    const dispose = createRenderEffect(() => {
      const nodes = resolved();
      // console.log('resolved', nodes)

      // 3. Handle the insertion
      if (Array.isArray(nodes)) {
        nodes.forEach((node) => container.appendChild(node));

        // 4. Cleanup: Remove nodes when the effect re-runs or component unmounts
        cleanups.push(() => {
          nodes.forEach((node) => {
            if (node.parentNode === container) {
              container.removeChild(node);
            }
          });
        });
      } else if (isDomNode(nodes)) {
        container.appendChild(nodes);
        cleanups.push(() => {
          if (nodes.parentNode === container) {
            container.removeChild(nodes);
          }
        });
      }
    });
    cleanups.push(dispose);
    // 5. Return the cleanup function
    onCleanup(()=>{
      cleanups.forEach((fn) => fn());
    });

  })

  // Portal returns nothing to its original parent's DOM location
  return null;
}

/** Render a JSX element into a DOM container (nested arrays, thunks, promises, and node types). */
export function render<T>(
  element: T,
  container: Element,
  context?: any
): () => void {
  if (!container) {
    throw new Error('Container element is required');
  }

  let rendererDispose: (() => void) | undefined;
  let disposeRoot: (() => void) | undefined;
  const disposers: (() => void)[] = [];

  // Wrap in createRoot to establish reactive ownership tree.
  // This is critical for context propagation (Provider/useContext).

  createRoot((dispose) => {
    batch(() => {
      // Clear container (but not when hydrating: we reuse the server DOM).
      if (!hydration.active) {
        container.textContent = '';
      }

      // Which build is running, on the element and as `window.Fluixi`, in development; here
      // rather than in core's render so the hydrate path gets it too. Production keeps the
      // empty mark only: a deployed page says it runs Fluixi without naming the release.
      if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) {
        stampVersions(container);
        warnOnVersionSkew();
      } else container.setAttribute(VERSION_ATTRIBUTE, '');

      // The code runs once, untracked, as core's `render` and Solid's do. Handed to `insert` as a
      // function it ran inside the insert's effect, so anything the app read while building made
      // that effect re-run it and build the whole app again.
      const code = element as unknown;
      insert(container, (typeof code === 'function' && !isSignal(code) ? untrack(code as () => unknown) : code) as any);
      return;
    });
    disposeRoot = dispose;

  });

  // Return cleanup function
  return () => {
    disposeRoot?.();
    rendererDispose?.();
    disposers.forEach((d) => d());
    container.textContent = '';
  };
}

export interface MountOptions {
  /** The element the tree goes into. Another framework may own it and its other children. */
  parent: Node;
  /** The tree goes before this child of `parent`; at the end when it is null or left out. */
  before?: Node | null;
}

/**
 * Render a tree into part of an element another framework owns, for adapters that host Fluixi
 * in React, Vue and the like.
 *
 * `render` empties its container and marks it, which would erase the host's nodes. `mount`
 * leaves the rest of `parent` alone: the tree sits between two comments placed before
 * `before`, and events are delegated on `parent` as well (see `scopeEvents`). The returned
 * dispose ends the tree and removes everything from the first comment to the second, so a host
 * that moves the tree moves that whole span.
 */
export function mount(code: unknown, { parent, before = null }: MountOptions): () => void {
  if ((typeof __FLUIXI_SERVER__ !== 'undefined' ? __FLUIXI_SERVER__ : isServer())) {
    throw new Error('[fluixi] mount() is for the browser; render on the server with renderToString().');
  }
  const start = document.createComment('fx-mount');
  const end = document.createComment('/fx-mount');
  parent.insertBefore(start, before);
  parent.insertBefore(end, before);
  const releaseEvents = scopeEvents(parent);
  let disposeRoot: (() => void) | undefined;
  // A new tree, even when a hydration is running around the call (a parent reading the
  // children a host placed): its nodes are built, never claimed from the server markup.
  runWithoutHydration(() =>
    createRoot((dispose) => {
      disposeRoot = dispose;
      insert(parent, (typeof code === 'function' && !isSignal(code) ? untrack(code as () => unknown) : code) as any, end);
    }),
  );
  return () => {
    if (!disposeRoot) return;
    disposeRoot();
    disposeRoot = undefined;
    releaseEvents();
    for (let node: Node | null = start; node; ) {
      const next: Node | null = node.nextSibling;
      node.parentNode?.removeChild(node);
      if (node === end) break;
      node = next;
    }
  };
}

/**
 * Normalize what `bind:` was given into a `[read, write]` pair.
 *
 * `createSignal` hands back that pair already; `signal` hands back `{ get, set }`. Both
 * are the same primitive, so `bind:value` has to take either, steering people to the
 * new API and then refusing it in a directive would be its own kind of broken.
 */
export function bindPair(source: any): [() => any, (value: any) => void] {
  if (Array.isArray(source)) return source as [() => any, (value: any) => void];
  // `signal(...)` is the accessor itself with `set` attached.
  if (typeof source === 'function' && typeof source.set === 'function') {
    return [source, source.set];
  }
  throw new TypeError(
    '[fluixi] bind: needs a signal, either `signal(...)` or the `[get, set]` pair from `createSignal(...)`.',
  );
}

// `@fluixi/dom/runtime` serves the whole runtime, as it did when it was one file.
export * from './events.js';
export * from './template.js';
export * from './insert.js';
export * from './props.js';
export * from './merge-props.js';
export { fnName, isAccessor, isSVGElement, makeArrayFlat } from './utils.js';

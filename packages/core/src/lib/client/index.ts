/**
 * @module @fluixi/core/client
 *
 * Implements client-side mounting and hydration logic using @fluixi/dom runtime.
 * Supports JSX and `html` templates.
 */

import {
  render as domRender,
  hydrate as domHydrate,
  beginAppHydration,
  endAppHydration,
  removeUnclaimedKeyed,
  clearHydrationKeys,
  prepareRender,
} from '@fluixi/dom';
// Registers core's version with the DOM runtime, which does the stamping. This entry is a
// separate subpath, so it does not otherwise load core's render, and without this the
// hydrate path marked the mount element with dom's version instead of core's.
import { registerVersion } from '../render/versions.js';
import { isDevelopment } from '../dev-env.js';
import { preloadRenderedModules } from '../render/module-ids.js';
import {
  deserializeHydrationData,
  setHydrating,
  cleanupHydration,
} from '../server/hydration.js';
import { render } from '../render/index.js';
import { createComponent, ensureIntegration } from '../render/component.js';
import { createMemo } from '@fluixi/reactive/signal';
import { createHead, setActiveHead, mountHead, stripHeadMarker } from '@fluixi/head';

// Connect the reactive system (signals, effects, batch) to the DOM runtime.
// Without this, createRenderEffect in @fluixi/dom is a one-shot call that never
// re-runs when signals change: breaking all JSX reactive updates.
// ensureIntegration();

/**
 * Mount application to DOM (Client-side Rendering)
 *
 * @example
 * ```typescript
 * import { mount } from '@fluixi/core/client';
 * import App from './App';
 *
 * mount(() => App(), document.getElementById('root'));
 * ```
 */
export function mount(App: () => any, container: HTMLElement | null) {
  if (!container) {
    throw new Error('Container element not found for mount()');
  }

  if (isDevelopment()) registerVersion();
  // Use @fluixi/dom render which handles reactivity and html templates
  domRender(() => App(), container);
}

export { hydrate } from '@fluixi/dom';

/** The modules loaded on demand the server page rendered: one list in the head, one per streamed part. */
function renderedModules(): string[] {
  const ids: string[] = [];
  for (const block of Array.from(document.querySelectorAll('script[type="application/json"][data-fx-modules]'))) {
    try {
      const list = JSON.parse(block.textContent ?? '') as unknown;
      if (Array.isArray(list)) for (const id of list) if (typeof id === 'string') ids.push(id);
    } catch {
      // A list that does not parse: its components load when they render.
    }
  }
  return ids;
}

/** Where a generated file-routes module leaves its route list (see `@fluixi/start`'s route codegen). */
const FILE_ROUTES_KEY = Symbol.for('fluixi.fileRoutes');

export interface StartClientOptions {
  /** CSS selector or HTMLElement for the app root. Default: '#app' */
  root?: string | HTMLElement;
  /** Force hydration mode. Default: auto-detect from __FLUIXI_HYDRATION__ marker */
  hydrate?: boolean;
  /**
   * The app's route tree (the same array passed to <Router routes={...}/>). When provided,
   * the lazy chunk(s) for the route matching the current URL are downloaded and awaited
   * before hydration, so each lazy file-route resolves synchronously and adopts the server
   * DOM in place (no fallback, no duplicate). Passing this also enables auto-hydration of a
   * server-rendered (non-empty) root, giving flash-free hydration with zero extra config.
   */
  routes?: any[];
}

/**
 * Standard entry point for client-side rendering or hydration.
 *
 * Auto-detects whether to hydrate (if server-rendered HTML is present)
 * or do a full client render.
 *
 * @example
 * ```ts
 * // entry-client.ts
 * import { startClient } from '@fluixi/core/client';
 * import App from './app';
 *
 * startClient(App);
 * ```
 */
/** The root, entered the way the compiler enters every other component. */
const rootOf = (App: (props?: any) => any) => createMemo(() => createComponent(App));

/**
 * Mount or hydrate an app in the browser.
 *
 * Hydration is detected from the marker the server render leaves behind, so the same
 * call works for a server-rendered page and a plain SPA. Pass `hydrate` to force it.
 *
 * Pass `routes` for a file-routed app. The chunks for the route matching the current URL
 * are downloaded and awaited before hydrating, which is what lets each lazy route resolve
 * synchronously and adopt the server's DOM rather than building a second copy beside it.
 *
 * @example
 * ```ts
 * await startClient(App, { root: '#app', routes });
 * ```
 */
export async function startClient(
  App: (props?: any) => any,
  options: StartClientOptions = {}
) {
  const container =
    typeof options.root === 'string'
      ? document.querySelector(options.root)
      : options.root ?? document.querySelector('#app');

  if (!container) {
    throw new Error(
      `[Fluixi] Mount container not found: ${options.root ?? '#app'}`
    );
  }

  if (isDevelopment()) registerVersion();

  // Hydrate when explicitly requested (`{ hydrate: true }`), when the server emits the
  // `__FLUIXI_HYDRATION__` marker, or, with a route tree in hand, when the mount root already
  // holds server-rendered content. A non-empty root means SSR/SSG ran, so reuse that DOM instead
  // of clearing and re-rendering (which flashes). Auto-hydration is gated on `routes` because
  // hydrating an app with async lazy file-routes is only safe once those chunks are preloaded
  // (below): without the route tree we can't preload, so we fall back to the render() path. A
  // client-only app mounts into an empty `<div id="root">` (firstElementChild null) -> client render.
  // A file-routed app's generated routes module registers its list, so an entry that passes no
  // `routes` still preloads the current route and hydrates.
  const routes = options.routes ?? ((globalThis as Record<symbol, unknown>)[FILE_ROUTES_KEY] as any[] | undefined);
  const serverRendered = (container as Element).firstElementChild != null;
  const hasServerDom = !!document.getElementById('__FLUIXI_HYDRATION__') || (!!routes && serverRendered);
  if (isDevelopment() && serverRendered && !hasServerDom && options.hydrate === undefined) {
    console.warn(
      '[fluixi] startClient renders the server-rendered page again instead of hydrating it: its server data is fetched again. Pass the route tree, `startClient(App, { routes })`, or `hydrate: true` when the app has no lazy routes.',
    );
  }
  const shouldHydrate = options.hydrate ?? hasServerDom;

  // Active head registry for this document: seo()/useHead() during the app render register here;
  // mountHead reconciles it into <head> after mount (reusing server tags by key) and keeps it live.
  const head = createHead();
  setActiveHead(head);

  // Drop a stray `<!--fh:...-->` head-transport comment if the server left one in the mount root
  // (streaming / custom servers that don't lift it into <head>). It would otherwise be the cursor's
  // first node and strand hydration: rebuilding the whole tree as a duplicate. Harmless no-op when
  // the server already extracted it (the supported adapter/prerender/dev paths do).
  stripHeadMarker(container as Element);
  // The same for the list of modules a host links stylesheets for (`<!--fx-m:...-->`).
  for (let n = (container as Element).firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 8 && (n as Comment).data.startsWith('fx-m:')) {
      n.remove();
      break;
    }
  }

  if (shouldHydrate) {
    // Before the first await: custom elements the server rendered upgrade while the route
    // chunks load, and wait for this hydration to hand them their owner.
    beginAppHydration();
    try {
      // Preload the lazy chunk(s) for the current route so they resolve synchronously during the
      // hydration render, the lazy boundary then adopts the server DOM in place instead of
      // resolving a tick later and rebuilding a duplicate. Dynamic import keeps the router out of
      // client-only bundles that never pass `routes`.
      // The app's own work before its first render (DI app initializers), alongside.
      const ready = prepareRender();
      if (routes && routes.length) {
        const { preloadRoutes } = await import('../router/index.js');
        await preloadRoutes(routes, window.location.pathname);
      }
      // Then the lazy components the server rendered inside the page, named in its module lists.
      await preloadRenderedModules(renderedModules());
      await ready;
      deserializeHydrationData();
      // A streamed boundary the server left on its fallback (it timed out or failed) still has its
      // markers: drop them with the fallback between, so the boundary hydrates as if the server
      // had rendered nothing there and shows its own fallback until its data arrives. Here, in the
      // task that hydrates, so no frame shows the page without either fallback.
      dropUnresolvedBoundaries(container as Element);
      setHydrating(true);
      // A memo around createComponent, which is what compiled JSX emits for every other
      // component. Called directly, the root is the one component the runtime never hears
      // about: nothing holds its return value, so no node is made and a graph of the
      // application starts at whatever the root happened to render.
      // Built inside hydrate, not as its argument: a memo runs when it is made, and made out
      // here the root would render before hydration is on, without the key scope the server
      // opened for it. Every key below would then be one level off and nothing adopted by key.
      domHydrate(() => rootOf(App), container as HTMLElement);
      // Handlers are now wired (delegated $$listeners attach during the hydration
      // render): replay any events the user fired before hydration.
      replayEvents();
    } finally {
      endAppHydration();
    }
    setTimeout(() => {
      setHydrating(false);
      // Late route chunks have had their chance to claim their markup: what nothing claimed
      // is server output the client did not render, or rendered differently.
      const removed = removeUnclaimedKeyed(container as Element);
      if (removed && typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
        console.warn(`[fluixi] hydration: removed ${removed} server element(s) the client did not render. Check for markup that depends on client-only state.`);
      }
      clearHydrationKeys();
      cleanupHydration();
    }, 100);
  } else {
    await prepareRender();
    render(() => rootOf(App), container as HTMLElement);
  }

  mountHead(head);
}

/**
 * Replay events captured before hydration by the server's eventCaptureScript
 * (window.__FX_REPLAY__). Hydration REUSES the server DOM, so each recorded target
 * is still live: re-dispatch a synthetic event on it so the app's delegated
 * handlers fire. Discrete events only (click/input/change/submit/keydown). No-op
 * when the capture script wasn't emitted (no queue).
 */
function replayEvents(): void {
  if (typeof window === 'undefined') return;
  const w = window as any;
  if (typeof w.__FX_REPLAY_STOP__ === 'function') w.__FX_REPLAY_STOP__();
  const queue = w.__FX_REPLAY__;
  w.__FX_REPLAY__ = undefined;
  w.__FX_REPLAY_STOP__ = undefined;
  if (!Array.isArray(queue) || queue.length === 0) return;
  for (const rec of queue) {
    const target: any = rec && rec.target;
    // Skip targets dropped by a hydration mismatch (recreated, not reconnected).
    if (!target || target.isConnected === false || typeof target.dispatchEvent !== 'function') continue;
    const type: string = rec.type;
    const ev =
      type === 'click'
        ? new MouseEvent(type, { bubbles: true, cancelable: true })
        : new Event(type, { bubbles: true, cancelable: true });
    target.dispatchEvent(ev);
  }
}

/** Replaces each `<!--fx-b:ID-->`…`<!--/fx-b:ID-->` range a streamed page left with a placeholder. */
function dropUnresolvedBoundaries(container: Element): void {
  if (typeof document === 'undefined') return;
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_COMMENT);
  const starts: Comment[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Comment;
    if (node.data.startsWith('fx-b:')) starts.push(node);
  }
  for (const start of starts) {
    const endData = '/' + start.data;
    let node: ChildNode | null = start.nextSibling;
    while (node && !(node.nodeType === 8 && (node as Comment).data === endData)) {
      const next = node.nextSibling;
      node.remove();
      node = next;
    }
    node?.remove();
    // Hydration finds this where the server's markup was, and builds the client's own there
    // without reporting a mismatch.
    start.replaceWith(document.createComment('fx-b'));
  }
}

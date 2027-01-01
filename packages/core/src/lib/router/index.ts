/**
 *
 * Renders the resolved match tree TOP-DOWN. Each layer's component is rendered
 * inside the PARENT layer's <Outlet/> scope, so a child route inherits whatever
 * context a parent layout provides. <Outlet/> is reactive but keyed on the child's
 * component reference, so it only re-renders when the child route at that depth
 * actually changes: sibling navigation reuses the layout, deeper navigation
 * leaves shallower layouts untouched.
 *
 * No parentGate, no deferred content memo: a child is rendered straight from the
 * matched array, never by re-entering a still-building parent, so deeply nested
 * <Outlet/> works at any depth.
 */
import {
  createSignal,
  createMemo,
  createResource,
  createEffect,
  createRoot,
  getOwner,
  onCleanup,
  runWithOwner,
  untrack,
  flush,
  createErrorBoundary,
  provideErrorBoundary,
  nearestErrorBoundary,
  isSignal,
} from '@fluixi/reactive/signal';
import {
  prepareComponents,
  runTransition,
  type TransitionMode,
} from './transition.js';
import {
  insert,
  createComponent,
  createNativeElement,
  setAttribute,
  getRequestEvent,
  isServer,
  setResponseRedirect,
  ErrorResetContext,
  resetOnNavigation,
  setResponseStatus,
  errorResponseStatus,
} from '@fluixi/dom';
import { isRouteRedirect, type RouteRedirect } from './redirect.js';
// Reactive context (not fluixi createProvider, which destructures children
// eagerly) so a `get children()` getter renders after the context is stamped.
import { createContext, useContext } from '@fluixi/reactive/signal';
import { get, type PathValue } from '@utilsbi/object';
import { deepEqual } from '@utilsbi/equal';

import { keepScroll } from './scroll.js';
import { createRouteAnnouncer, type AnnounceOptions } from './announce.js';

export { announce, type AnnounceFocus, type AnnounceOptions } from './announce.js';
import {
  createRouter as createCoreRouter,
  createBrowserHistory,
  matchRoutes,
  matchPath,
  type RouteDefinition,
  type MatchedRoute,
  type Router as CoreRouter,
  type HistoryAdapter,
  type RouterLocation,
  type NavigateOptions,
} from '@fluixi/router';

// Contexts

interface RouterCtxValue {
  router: CoreRouter<any>;
  location: () => RouterLocation;
  params: () => Record<string, string>;
  /** True from a navigation's start until the route it lands on has its modules and data. */
  isRouting: () => boolean;
  /** Counts a layer's data load toward `isRouting` until the promise settles. */
  trackLoad: <T>(result: T) => T;
  /** The Router's `error` option, for a route that failed with no boundary of the app above. */
  routeError?: (error: unknown, reset: () => void) => any;
  /** Start loading the code of the route `href` leads to, once per path. */
  preload: (href: string) => void;
}
const RouterContext = createContext<RouterCtxValue>(undefined, 'router');

/** What an <Outlet/> needs to render the next layer. */
interface OutletCtxValue {
  depth: number;
  matched: () => MatchedRoute<any>[];
  params: () => Record<string, string>;
  location: () => RouterLocation;
  /** Only set on the root: rendered when nothing matched, instead of a blank page. */
  notFound?: () => any;
}
const OutletContext = createContext<OutletCtxValue | undefined>(undefined, 'outlet');

const LevelParamsContext = createContext<Record<string, string>>(undefined, 'route-params');
const RouteDataContext = createContext<(() => any) | undefined>(undefined, 'route-data');

interface RouteDataArgsLocal {
  params: () => Record<string, string>;
  location: () => RouterLocation;
}

// Rendering

/** A rendered layer, and whether its route data has arrived. */
interface Layer {
  view: any;
  ready: () => boolean;
}

/** Render one matched layer: load its data, stamp its contexts, run its component. */
function renderLayer(
  m: MatchedRoute<any>,
  depth: number,
  base: Omit<OutletCtxValue, 'depth'>
): Layer {
  // Load this layer's data once. createResource integrates with the nearest
  // Suspense; it is owned by the enclosing memo, so it is recreated only when this
  // layer's route changes (not on deeper navigation).
  let data: (() => any) | undefined;
  // Set when this layer's data redirected and the page must not render: on the server the
  // response is a redirect, or, once headers have gone out, the page redirects from itself.
  const [redirected, setRedirected] = createSignal<{ to: string; late: boolean } | null>(null);
  const loader = (m.route as RouteDefinition<any>).data as
    | ((
        args: RouteDataArgsLocal,
        owner: unknown,
        isCancelled: () => boolean,
        trackDeps: (deps: () => unknown) => void
      ) => any)
    | undefined;
  if (typeof loader === 'function') {
    let cancelled = false;
    onCleanup(() => {
      cancelled = true;
    });
    const owner = getOwner();
    const router = useContext(RouterContext);
    // The route's `routeDeps`, once its module has loaded: a change loads the layer again.
    let watching = false;
    const trackDeps = (deps: () => unknown) => {
      if (watching || cancelled) return;
      watching = true;
      runWithOwner(owner as never, () => {
        let last: unknown[] | undefined;
        createEffect(() => {
          const value = deps();
          const now = Array.isArray(value) ? value : [value];
          const before = last;
          last = now;
          // A signal written with the values it had, a session refreshed for the same user, is no change.
          if (!before || (before.length === now.length && now.every((v, i) => Object.is(v, before[i])))) return;
          untrack(() => void refetch());
        });
      });
    };
    // Whether the loader looked at the location: only then does a change of query string,
    // which keeps this layer, concern it. Unknown until it has run here: a page hydrated from
    // the server got its data without running it.
    let readsLocation: boolean | undefined;
    // The request this render answers, taken now: the load settles after awaits, where the
    // ambient request may be gone.
    const request = isServer() ? getRequestEvent()?.request : undefined;
    const follow = (redirect: RouteRedirect, left: () => void): unknown => {
      if (isServer()) {
        const recorded = setResponseRedirect(redirect.to, redirect.status, request ?? undefined);
        setRedirected({ to: redirect.to, late: !recorded });
        return undefined;
      }
      queueMicrotask(() => {
        if (!cancelled) router?.router.navigate(redirect.to, { replace: true });
        left();
      });
      // Stays loading: the page never renders with data it does not have.
      return new Promise(() => {});
    };
    const settle = (value: unknown, left: () => void): unknown =>
      value instanceof Promise || (value !== null && typeof value === 'object' && typeof (value as PromiseLike<unknown>).then === 'function')
        ? Promise.resolve(value).catch((error: unknown) => (isRouteRedirect(error) ? follow(error, left) : Promise.reject(error)))
        : value;
    const [resource, { refetch }] = createResource(() => {
      // The params and location this load is for, fixed now. Accessors read later would see
      // the next navigation's: a lazy route reads them after its module resolves, and a
      // reload a revalidation started just before a navigation then ran with the next page's
      // params (an empty id).
      const params = untrack(base.params);
      const location = untrack(base.location);
      readsLocation = false;
      let result: unknown;
      try {
        result = loader(
          {
            params: () => params,
            location: () => {
              readsLocation = true;
              return location;
            },
          },
          owner,
          () => cancelled,
          trackDeps,
        );
      } catch (error) {
        if (!isRouteRedirect(error)) throw error;
        result = Promise.reject(error);
      }
      // A redirected load never settles, so the router stops counting it once it has moved on.
      let left!: () => void;
      const gone = new Promise<void>((resolve) => (left = resolve));
      result = settle(result, left);
      if (router && result instanceof Promise) router.trackLoad(Promise.race([result, gone]));
      return result;
      // The route answers with this: its status, a redirect, the page's title. A streamed page
      // holds its first part for it.
    }, { critical: true });
    // A page hydrated from the server has its data without running the loader, which is where
    // `routeDeps` reaches trackDeps: the route can hand them over without loading.
    const depsOf = (m.route as RouteDefinition<any>).meta?.routeDeps;
    if (!isServer() && typeof depsOf === 'function') {
      Promise.resolve((depsOf as () => unknown)()).then(
        (deps) => {
          if (typeof deps === 'function') trackDeps(deps as () => unknown);
        },
        () => {},
      );
    }
    // A revalidated cache entry: load again. The page stays on screen with its current data.
    // Not a page on its way out (another route matched at this depth, kept until the next one
    // has its data): its loader would run with the params of the page replacing it.
    onCleanup(
      onRevalidate(() => {
        if (untrack(() => base.matched()[depth]?.route) !== m.route) return;
        void refetch();
      }),
    );
    // A navigation that changes only this layer's params, or only the query string, keeps the
    // layer, so nothing else would load its data for them. Params compared by value: `matched`
    // is rebuilt on every navigation. The query counts only for a loader that read the
    // location; the hash never does.
    let loadedFor = untrack(() => JSON.stringify(base.matched()[depth]?.params ?? {}));
    let searchedFor = untrack(() => base.location().search);
    createEffect(() => {
      const now = base.matched()[depth];
      const search = base.location().search;
      // Another route at this depth: this page is on its way out, kept only until the next
      // one has its data, and the new params are not for it.
      if (now?.route !== m.route) return;
      const params = JSON.stringify(now.params ?? {});
      const paramsMoved = params !== loadedFor;
      const searchMoved = readsLocation !== false && search !== searchedFor;
      loadedFor = params;
      searchedFor = search;
      if (paramsMoved || searchMoved) untrack(() => void refetch());
    });
    // A failed load throws where the page reads it, so the nearest ErrorBoundary shows it.
    // A resource reads as undefined once it has failed, which left the page empty and gave
    // nothing a chance to catch the error.
    // A memo, so what reads it runs when the value changes and not at every step of a reload.
    const current = createMemo(() => {
      const error = (resource as unknown as { error?: unknown }).error;
      if (error !== undefined && error !== null) throw error;
      // Loading again (new params, a revalidation): the page keeps its current data. Reading
      // the resource itself would suspend, and a Suspense boundary above would take the page
      // out of the document until the data arrives, losing what the reader had in it.
      const r = resource as unknown as { state?: string; latest?: unknown };
      if (r.state === 'refreshing') return r.latest;
      return resource();
    }, undefined, { internal: true });
    data = () => current();
    Object.defineProperty(data, 'loading', { get: () => (resource as unknown as { loading: boolean }).loading });
    Object.defineProperty(data, 'state', { get: () => (resource as unknown as { state: string }).state });
  }

  const buildPage = () =>
    RouteDataContext.Provider({
      value: data,
      get children() {
        return LevelParamsContext.Provider({
          value: m.params,
          get children() {
            return OutletContext.Provider({
              value: { depth, ...base },
              get children() {
                return createComponent(m.component, {});
              },
            });
          },
        });
      },
    });

  if (!data) return { view: buildPage(), ready: () => true };

  // Gate on the data being resolved, like the old router, so the page reads
  // ready data (rd() returns the value, not a thrown promise) and works without a
  // Suspense boundary. Signal-gated (`ready` only flips when loading actually
  // changes) so navigation re-renders don't re-run this and rebuild the page.
  const res = data as () => any;
  // The first load only. A refetch after revalidate keeps the page, showing the old data until the new arrives.
  const isLoading = () => {
    const state = (res as unknown as { state?: string }).state;
    return state === undefined ? ((res as any).loading as boolean) : state === 'pending' || state === 'unresolved';
  };
  // untrack the initial read so the enclosing render memo doesn't subscribe to the
  // resource state (that would re-run renderLayer and recreate the resource, a loop).
  const [ready, setReady] = createSignal(untrack(() => !isLoading()));
  createEffect(() => setReady(!isLoading()));
  return {
    view: createMemo(() => {
      const away = redirected();
      if (away) return away.late ? redirectInPage(away.to) : null;
      return ready() ? buildPage() : null;
    }),
    ready,
  };
}

/**
 * A redirect the server could no longer give as a status (the page was already streaming): the
 * browser runs the script as it parses it, before anything hydrates; the refresh covers a page
 * without scripts.
 */
function redirectInPage(to: string) {
  const target = JSON.stringify(to).replace(/</g, '\\u003c');
  const refresh = createNativeElement('meta');
  setAttribute(refresh, 'http-equiv', 'refresh');
  setAttribute(refresh, 'content', `0;url=${to}`);
  const script = createNativeElement('script');
  insert(script, `location.replace(${target})`);
  return [refresh, script];
}

/**
 * Renders the next matched layer, reactively but keyed on its component ref so the
 * child is only rebuilt when the route at this depth changes. Used by both <Outlet/>
 * and the Router root.
 */
function renderChild(ctx: OutletCtxValue): any {
  const childIdx = ctx.depth + 1;

  // Gate rendering on the child component reference through a SIGNAL, not a direct
  // memo read. This reactive core marks the whole downstream memo chain stale on any
  // signal write (no value check), so a memo that read `matched` would re-run on
  // every navigation and re-render the child. A signal only notifies when its value
  // actually changes, so the render memo below re-runs only when the route at this
  // depth changes: sibling navigation reuses the layout, deeper navigation leaves
  // this level untouched. Each child renders in a root attached to this owner (below),
  // so it stays connected to the Suspense / context owner chain.
  const [childComp, setChildComp] = createSignal<any>(
    untrack(() => ctx.matched()[childIdx]?.component)
  );
  createEffect(() => {
    const c = ctx.matched()[childIdx]?.component;
    // `matched` is invalidated more than once per navigation, so this effect runs more
    // than once. Writing only on a real change keeps the redundant runs from touching
    // the graph at all.
    if (untrack(childComp) !== c) setChildComp(() => c);
  });

  // Each layer lives in its own root under this Outlet's owner: attached, so context and
  // Suspense reach it, but not owned by the memo below, so a newer layer does not dispose it.
  // That is what lets the page on screen stay there while the next one loads its data.
  const owner = getOwner();
  type Mounted = Layer & { dispose: () => void };
  let shown: Mounted | null = null;
  let pending: Mounted | null = null;
  const drop = (layer: Mounted | null) => layer?.dispose();
  onCleanup(() => {
    drop(shown);
    drop(pending);
    shown = pending = null;
  });

  const incoming = createMemo((): Mounted | null => {
    const component = childComp();
    if (!component) return null;
    const m = untrack(() => ctx.matched())[childIdx];
    return runWithOwner(owner, () =>
      createRoot((dispose) => ({
        ...withRouteBoundary(() => renderLayer(m, childIdx, { matched: ctx.matched, params: ctx.params, location: ctx.location })),
        dispose,
      })),
    );
  }, undefined, { ownsBranches: true });

  return createMemo(() => {
    const next = incoming();
    if (!next) {
      drop(shown);
      drop(pending);
      shown = pending = null;
      // No route at this depth. At the root (the only ctx carrying `notFound`) that means the
      // URL matched nothing: render the not-found fallback instead of a blank page. Nested
      // Outlets have no `notFound`, so they stay null (a missing child is just an empty Outlet).
      return ctx.notFound ? ctx.notFound() : null;
    }
    if (next === shown) return shown.view;
    // A newer navigation superseded the one still loading.
    if (pending && pending !== next) drop(pending);
    pending = next;
    // Keep the current page until the next one has its data. Nothing on screen yet (first
    // render, hydration): show the next one straight away, its own gate handles loading.
    if (shown && !next.ready()) return shown.view;
    drop(shown);
    shown = next;
    pending = null;
    return shown.view;
  }, undefined, { ownsBranches: true });
}

/**
 * Resolve the Router's `notFound` prop to a renderable view. A component is instantiated; an
 * element/value is returned as-is; when omitted, a minimal built-in 404 keeps the page from
 * rendering blank. Prefer a catch-all file route (`[...slug].tsx` -> `*`) when the 404 should sit
 * inside your layout, this prop is the app-level fallback for an otherwise unmatched URL.
 */
function renderNotFound(notFound: any): any {
  if (notFound == null) return buildDefaultNotFound();
  return typeof notFound === 'function' ? createComponent(notFound, {}) : notFound;
}

/** Minimal, unstyled-enough default 404 (single element so it hydrates cleanly). */
function buildDefaultNotFound(): any {
  const el = createNativeElement('div');
  setAttribute(el, 'class', 'fx-not-found');
  setAttribute(el, 'role', 'main');
  setAttribute(
    el,
    'style',
    'min-height:60vh;display:grid;place-content:center;gap:.25rem;text-align:center;' +
      'font-family:system-ui,-apple-system,sans-serif',
  );
  const h1 = createNativeElement('h1');
  setAttribute(h1, 'style', 'margin:0;font-size:2.5rem;font-weight:700');
  insert(h1, '404');
  const p = createNativeElement('p');
  setAttribute(p, 'style', 'margin:0;opacity:.7');
  insert(p, 'This page could not be found.');
  el.appendChild(h1);
  el.appendChild(p);
  return el;
}

/** The boundaries the router adds itself, told apart from the app's. */
const routeBoundaries = new WeakSet<object>();

/**
 * Give a layer its own boundary when no boundary of the app sits above it, so a route that
 * fails shows the router's error view in its own place, the layouts around it kept, instead
 * of leaving the previous page on screen under the new URL. An app's ErrorBoundary above
 * catches first and this adds nothing. A page's layer is replaced on navigation; a layout's
 * stays, so its boundary also clears when another location is committed.
 */
function withRouteBoundary(build: () => Layer): Layer {
  const above = nearestErrorBoundary();
  if (above && !routeBoundaries.has(above)) return build();
  const boundary = createErrorBoundary() as ReturnType<typeof createErrorBoundary> & { reset(): void; setError(e: unknown): void };
  routeBoundaries.add(boundary);
  const navigation = useContext(ErrorResetContext);
  if (navigation) resetOnNavigation(navigation, boundary);
  const option = useContext(RouterContext)?.routeError;
  let layer: Layer;
  try {
    layer = provideErrorBoundary(boundary, build);
  } catch (error) {
    // Thrown while the route's component was being created, the whole page not built: on
    // the server that is the render itself, which would otherwise fail the response.
    if (error && typeof (error as { then?: unknown }).then === 'function') throw error;
    boundary.setError(error);
    layer = { view: null, ready: () => true };
  }
  // A plain function the route returned is called by whatever inserts it, under its owner,
  // outside this boundary: its error would miss it. Called through here, it reports back.
  // A memo (a page that is a `Show`) throws at whoever reads it, the layout, so it goes through
  // here too: marked as the signal it is, for its inserter, and the same wrapper at each read.
  const guarded = new WeakMap<object, unknown>();
  const guard = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(guard);
    if (typeof value !== 'function') return value;
    let read = guarded.get(value);
    if (!read) {
      read = () => attempt(value as () => unknown);
      for (const mark of Object.getOwnPropertySymbols(value)) (read as Record<symbol, unknown>)[mark] = (value as unknown as Record<symbol, unknown>)[mark];
      guarded.set(value, read);
    }
    return read;
  };
  const attempt = (fn: () => unknown): unknown => {
    try {
      const value = guard(fn());
      // Content built by this call may have failed in one of its effects.
      const caught = isServer() ? boundary.caught() : undefined;
      return caught === undefined ? value : untrack(() => renderRouteError(option, caught, boundary.reset));
    } catch (error) {
      if (error && typeof (error as { then?: unknown }).then === 'function') throw error;
      // The server writes its HTML once, from this very read: the error view goes in now.
      if (isServer()) {
        boundary.setError(error);
        return untrack(() => renderRouteError(option, error, boundary.reset));
      }
      // In the browser, after the current run, as the graph's own handler does inside a
      // computation.
      queueMicrotask(() => boundary.setError(error));
      return null;
    }
  };
  const content = layer.view;
  return {
    ...layer,
    view: createMemo(() => {
      // On the server, an effect of the page that failed while it was built has only been
      // recorded so far: its view still holds the empty element it was writing into.
      const error = boundary.error() ?? (isServer() ? boundary.caught() : undefined);
      if (error !== undefined) return untrack(() => renderRouteError(option, error, boundary.reset));
      // The layer's view is a memo that builds the route: read here, so a component that reads
      // its failed data while it is built throws here too.
      return isSignal(content) ? attempt(content as () => unknown) : guard(content);
    }),
  };
}

/** What the router shows for an error nothing in the app caught. */
function renderRouteError(option: RouterProps['error'], error: unknown, reset: () => void): any {
  // Caught here rather than left to reach the top, so log it the way an uncaught error would be.
  console.error(error);
  const status = errorResponseStatus(error);
  // The page the server sends in its place is a failure, not a 200.
  if (isServer()) setResponseStatus(status);
  if (option) return option(error, reset);
  // A route that found nothing reads the same as a URL that matched nothing.
  return status === 404 ? buildDefaultNotFound() : buildDefaultError();
}

/** Minimal default for a failed page, nothing of the error in it: it can carry internals. */
function buildDefaultError(): any {
  const el = createNativeElement('div');
  setAttribute(el, 'class', 'fx-route-error');
  setAttribute(el, 'role', 'alert');
  setAttribute(
    el,
    'style',
    'min-height:60vh;display:grid;place-content:center;gap:.25rem;text-align:center;' +
      'font-family:system-ui,-apple-system,sans-serif',
  );
  const h1 = createNativeElement('h1');
  setAttribute(h1, 'style', 'margin:0;font-size:1.5rem;font-weight:700');
  insert(h1, 'Something went wrong');
  const p = createNativeElement('p');
  setAttribute(p, 'style', 'margin:0;opacity:.7');
  insert(p, 'This page could not be loaded.');
  el.appendChild(h1);
  el.appendChild(p);
  return el;
}

// Router

export interface RouterProps<C = any> {
  routes: RouteDefinition<C>[];
  base?: string;
  history?: HistoryAdapter;
  /**
   * Rendered when the current URL matches no route, a component, an element, or any renderable.
   * Defaults to a minimal built-in 404 so an unmatched URL never renders a blank page. For a 404
   * that keeps your layout/chrome, add a catch-all file route instead (`[...slug].tsx` -> `*`).
   */
  notFound?: any;
  /**
   * Rendered in place of a route that throws when no `ErrorBoundary` of the app catches it, a
   * route whose data failed being the common case; the layouts around it stay. Called with the
   * error and a `reset` that renders the route again. Defaults to a minimal built-in view that
   * shows nothing of the error (the not-found view for a 404); the error itself is logged.
   * Navigating to another route clears it. On the server the response takes the error's
   * `status` when it is 400 to 599, 500 otherwise.
   */
  error?: (error: unknown, reset: () => void) => any;
  /**
   * How route changes are presented. `'auto'` (the default) hands the DOM swap to the
   * browser's View Transition API where there is one, and navigates directly where
   * there is not; `'none'` always navigates directly.
   *
   * A reader who asked for reduced motion never gets an animation either way. Styling
   * is the native mechanism: `::view-transition-old(root)` and
   * `::view-transition-new(root)`: so the router imposes no visual style of its own.
   */
  transition?: TransitionMode;
  /**
   * Tell screen readers about each client navigation, as a page load would: the new page's
   * title (or first `h1`, or path) is announced, and focus moves to its `<main>`. On by default;
   * `{ focus: 'h1' }` or `{ focus: false }` changes where focus goes, `false` turns it all off.
   */
  announce?: boolean | AnnounceOptions;
}

/**
 * The presentation for the navigation about to happen, handed from `useNavigate` to the
 * subscriber in `Router`. Read and cleared within the same synchronous call.
 */
let pendingTransitionMode: TransitionMode | undefined;

/**
 * The router. Matches the current URL against `routes` and renders what matches.
 *
 * Supplies the router context everything below reaches through `useRouter`,
 * `useNavigate` and `Link`, so those only work inside it. `history` defaults to a
 * browser history; pass a memory history for tests or a server render. An unmatched URL
 * renders `notFound`, which defaults to a minimal built-in page so a bad URL is never
 * blank. For a 404 that keeps your layout, add a catch-all file route instead.
 *
 * @example
 * ```ts
 * html`<${Router} routes=${routes} base="/app" />`;
 * ```
 */
export function Router<C = any>(props: RouterProps<C>) {
  const history = props.history ?? createBrowserHistory();
  const router = createCoreRouter<C>({
    routes: props.routes,
    base: props.base,
    history,
  });

  const [state, setState] = createSignal(router.state());
  // A navigation in flight, and the layer data loads it started: together they are
  // `useIsRouting()`, what a progress bar reads.
  const [navigating, setNavigating] = createSignal(false);
  const [loads, setLoads] = createSignal(0);

  /**
   * Which navigation is allowed to commit.
   *
   * Preparation is async, so two navigations can be in flight at once: A→B starts
   * loading B's chunk, the reader clicks through to C before it lands. Each navigation
   * takes the next number and checks it is still the current one before writing the
   * match signal, so B resolving late finds itself superseded and returns without
   * touching anything. Without this, B would commit over C, the URL would say /c and
   * the page would show B.
   */
  let navigationId = 0;

  // The window's scroll, for a browser history: where each navigation lands once its page is
  // shown. `arrived` is the navigation whose page was last committed.
  const scroll = history.window ? keepScroll(router.state().location) : undefined;
  const announcer =
    scroll && props.announce !== false ? createRouteAnnouncer(props.announce === true ? {} : props.announce) : undefined;
  let arriving: { id: number; location: RouterLocation; from: RouterLocation | undefined } | null =
    scroll ? { id: 0, location: router.state().location, from: undefined } : null;
  const [arrived, setArrived] = createSignal(0);

  /**
   * How to present the next commit, set by `useNavigate` immediately before it calls
   * into the core router.
   *
   * A module-level hand-off rather than a parameter because the core router's
   * `navigate` does not carry options through to its listeners, and it notifies
   * synchronously: the value is written and read within the same call, never left
   * lying around for an unrelated navigation to pick up.
   */
  const takeMode = (): TransitionMode => {
    const mode = pendingTransitionMode ?? (props.transition ?? 'auto');
    pendingTransitionMode = undefined;
    return mode;
  };

  const unsub = router.subscribe((next) => {
    const id = ++navigationId;
    const mode = takeMode();
    setNavigating(true);
    if (scroll) {
      scroll.leave();
      announcer?.leave();
      arriving = { id, location: next.location, from: untrack(state).location };
    }

    // Load the modules the next route needs before anything is torn down, so a lazy
    // route renders straight through instead of suspending into a fallback with the
    // old page already gone.
    const prepared = prepareComponents(
      (next.match?.matched ?? []).map((m) => m.component).filter(Boolean),
    );

    const commit = () => {
      setState(next);
      // The write only queues; effects are scheduled. Flushing here is what lets the
      // browser snapshot a settled DOM rather than a half-built one. The layers built by
      // the flush have registered their data loads, so `isRouting` stays true through them.
      const flushed = flush();
      if (id === navigationId) setNavigating(false);
      if (scroll) setArrived(id);
      return flushed;
    };

    if (!prepared) {
      // Nothing to wait for: stay on the tick this navigation was already on.
      void runTransition(mode, commit);
      return;
    }

    void prepared.then(() => {
      // Superseded while the module loaded. The newer navigation owns the DOM now.
      if (id !== navigationId) return;
      return runTransition(mode, commit);
    });
  });

  onCleanup(() => {
    unsub();
    scroll?.dispose();
    announcer?.dispose();
    router.destroy();
    // Anything still preparing is now stale, so nothing can commit into a torn-down
    // router.
    navigationId++;
  });

  // Drop pathless layers (no component), their params still appear in the merged
  // params exposed by RouterContext.
  const matched = createMemo(() =>
    (state().match?.matched ?? []).filter((m) => m.component)
  );

  // Paths whose route code was asked for already: a pointer passing over a link twice loads once.
  const preloaded = new Set<string>();
  // Hrefs whose data is being warmed now: a second intent while one runs adds nothing.
  const warming = new Set<string>();
  const ctx: RouterCtxValue = {
    router: router as CoreRouter<any>,
    preload(href) {
      // An app path only: `href` is relative to `base`, as navigate takes it.
      const path = href.split(/[?#]/)[0]!;
      if (!path.startsWith('/') || path.startsWith('//')) return;
      if (!preloaded.has(path)) {
        preloaded.add(path);
        void preloadRoutes(props.routes, path).catch(() => preloaded.delete(path));
      }
      // Data goes stale, so unlike code it is warmed on every intent; a fresh cached entry costs
      // nothing, and one run per href at a time.
      if (warming.has(href)) return;
      const run = preloadRouteData(props.routes, href);
      if (!run) return;
      warming.add(href);
      void run.finally(() => warming.delete(href)).catch(() => {});
    },
    location: createMemo(() => state().location),
    params: createMemo(() => state().match?.params ?? {}),
    isRouting: () => navigating() || loads() > 0,
    routeError: props.error,
    // Counted by the promise, not by an owner: a load a newer navigation superseded still
    // settles and uncounts itself, and a resource seeded from the server never calls it.
    trackLoad(result) {
      if (result && typeof (result as { finally?: unknown }).finally === 'function') {
        setLoads((n) => n + 1);
        void (result as unknown as Promise<unknown>).finally(() => setLoads((n) => n - 1)).catch(() => {});
      }
      return result;
    },
  };

  // Scroll once the page is on screen: after its modules and its data, which is when the
  // router stops routing, and a frame later, before that frame is painted. The page's own
  // effects fill it in after the router's (an article set through innerHTML), and a scroll
  // into a page not yet filled is cut short to its height. A newer navigation takes over
  // from one still loading.
  if (scroll) {
    const nextFrame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn: () => void) => setTimeout(fn, 0);
    createEffect(() => {
      const id = arrived();
      if (ctx.isRouting()) return;
      const next = arriving;
      if (!next || next.id !== id || id !== navigationId) return;
      arriving = null;
      nextFrame(() => {
        if (id !== navigationId) return;
        scroll.arrive(next.location, next.from);
        announcer?.arrive(next.location, next.from);
      });
    });
  }

  // Render depth 0 (a virtual parent at depth -1 so the root reuses the same path).
  const root: OutletCtxValue = {
    depth: -1,
    matched,
    params: ctx.params,
    location: ctx.location,
    // Only the root carries this: renderChild shows it when the URL matched nothing.
    notFound: () => renderNotFound(props.notFound),
  };

  // Intent on any in-app anchor, not only a <Link>: links drawn by custom elements (a sidebar,
  // a list of rows) are plain anchors, and their pages opened without code or data ready.
  if (!isServer() && typeof document !== 'undefined') {
    let last: Element | null = null;
    const intent = (event: Event) => {
      const link = (event.composedPath() as Element[]).find((node) => node instanceof HTMLAnchorElement) as HTMLAnchorElement | undefined;
      if (!link || link === last) return;
      last = link;
      if (link.dataset['preload'] === 'false' || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
      const href = link.getAttribute('href') ?? '';
      // An app path, as a <Link> takes it; anything else is not this router's.
      if (href.startsWith('/') && !href.startsWith('//')) ctx.preload(href);
    };
    // Leaving the link, not moving between its own children.
    const left = (event: Event) => {
      const to = (event as PointerEvent).relatedTarget as Node | null;
      if (last && !(to && last.contains(to)) && (event.composedPath() as Element[]).includes(last)) last = null;
    };
    document.addEventListener('pointerover', intent, { passive: true });
    document.addEventListener('focusin', intent);
    document.addEventListener('pointerout', left, { passive: true });
    onCleanup(() => {
      document.removeEventListener('pointerover', intent);
      document.removeEventListener('focusin', intent);
      document.removeEventListener('pointerout', left);
    });
  }

  // Build the root view once, lazily, inside the provider's children getter: the
  // getter must run in the provider scope (so components can useRouter), but the
  // reactive provider re-invokes it whenever content changes: caching keeps the
  // root chain from being rebuilt on every navigation.
  let rootView: any;
  const where = (l: { pathname: string; search: string }) => l.pathname + l.search;
  const navigationForErrors = {
    committed: createMemo(() => where(state().location)),
    current: () => where(history.get()),
  };
  return RouterContext.Provider({
    value: ctx,
    get children() {
      // A boundary anywhere below clears a caught error once another route is committed,
      // so a failed page's error is not shown on the page that replaced it.
      return ErrorResetContext.Provider({
        value: navigationForErrors,
        get children() {
          return (rootView ??= renderChild(root));
        },
      });
    },
  });
}

// Outlet

/** Renders this layout's child route, inside this layout's context. */
export function Outlet() {
  const ctx = useContext(OutletContext);
  if (!ctx) return null;
  return renderChild(ctx);
}

/**
 * Start loading the code of the route a path leads to, for navigation that does not go through
 * a `<Link>`: a row that navigates on click, a command palette. Call the returned function on
 * the same intent a link uses (pointer over it, focus).
 */
export function usePreloadRoute(): (href: string) => void {
  const ctx = useContext(RouterContext);
  return (href) => ctx?.preload(href);
}

/**
 * Whether a navigation is in progress: from the moment it starts until the route it lands on
 * has loaded its modules and its route data. For a progress bar or a busy cursor.
 *
 * `delay` holds the `true` back until the navigation has lasted that many milliseconds, so a
 * navigation that settles at once shows nothing. It still turns `false` the moment it ends.
 *
 * @example
 * ```tsx
 * const routing = useIsRouting({ delay: 120 });
 * <div class="progress" data-active={() => (routing() ? '' : undefined)} />
 * ```
 */
export function useIsRouting(options: { delay?: number } = {}): () => boolean {
  const routing = useContext(RouterContext)?.isRouting ?? (() => false);
  const delay = options.delay ?? 0;
  if (delay <= 0) return routing;
  const [late, setLate] = createSignal(false);
  createEffect(() => {
    if (!routing()) {
      setLate(false);
      return;
    }
    const timer = setTimeout(() => setLate(true), delay);
    onCleanup(() => clearTimeout(timer));
  });
  return () => routing() && late();
}

/** Navigate to `to` on mount (replace by default). Renders nothing. */
export function Redirect(props: { to: string; replace?: boolean }) {
  const ctx = useContext(RouterContext);
  // Nothing to do without a router, and nothing to navigate on the server.
  if (ctx && !isServer()) {
    // Navigate after the current render commits. Navigating during render (an effect
    // running mid-render) updated the location but the route never re-matched, so the
    // target never showed. Guard against firing if this Redirect is torn down first.
    let cancelled = false;
    onCleanup(() => (cancelled = true));
    queueMicrotask(() => {
      if (!cancelled) ctx.router.navigate(props.to, { replace: props.replace !== false });
    });
  }
  return null;
}


// Hooks

// Safe stub returned by useRouter on the SERVER when no RouterContext is on the owner
// chain. That happens during a late/detached re-render: e.g. a slow data resource
// settling after renderToStringAsync already serialized the response and disposed the
// root: whose output is discarded. Returning this (instead of throwing) prevents a
// floating rejection that crashes the dev server / shows an error overlay seconds
// after the page already rendered.
const _ssrRouterStub: RouterCtxValue = {
  router: { navigate: () => {} } as unknown as CoreRouter<any>,
  location: () =>
    ({ pathname: '', search: '', hash: '', query: {} }) as unknown as RouterLocation,
  params: () => ({}),
  preload: () => {},
  isRouting: () => false,
  trackLoad: (result) => result,
};

/**
 * The router context: the router itself, the current match, and the location.
 *
 * Safe to call during a server render, where a detached context yields a no-op stub
 * rather than throwing, since an SSR pass has nowhere to navigate to. On the client a
 * missing router is genuine misuse and throws, because the alternative is a component
 * that silently never navigates.
 */
export function useRouter(): RouterCtxValue {
  const ctx = useContext(RouterContext);
  if (ctx) return ctx;
  // On the server, degrade to a no-op stub (see above). On the client, a missing
  // router is genuine misuse: throw.
  if (isServer()) return _ssrRouterStub;
  throw new Error('[router] useRouter must be used within <Router>');
}

/**
 * Reactive merged params across all matched layers, as an accessor. Deep-equal
 * memoized so it only notifies when a value actually changes (the underlying
 * params object is rebuilt on every transition).
 */
export function useParams<
  T extends Record<string, string> = Record<string, string>,
>(): () => T {
  const params = useRouter().params;
  return createMemo(() => params() as T, {} as T, {
    equals: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
}

/** Params introduced at the nearest matched layer. */
export function useLevelParams(): Record<string, string> {
  return useContext(LevelParamsContext) ?? {};
}

/**
 * Reactive accessor for a single route param. Default `===` equality on the
 * string value, so it only re-triggers when this key changes, not when other
 * params at the same level change.
 */
export function useParam(key: string): () => string | undefined {
  const params = useParams();
  return createMemo(() => params()[key]);
}

/**
 * Derive a stable value from route params. Only re-triggers when the selector's
 * return value changes. For object returns, pass a custom `equals`.
 *
 * @example
 * const ids = useParamSelector((p) => ({ wsId: p.workspaceId, chId: p.channelId }), deepEqual);
 */
export function useParamSelector<T>(
  selector: (params: Record<string, string>) => T,
  equals?: (a: T, b: T) => boolean
): () => T {
  const params = useParams();
  return createMemo(
    () => selector(params()),
    undefined as T,
    equals ? { equals } : undefined
  );
}

/**
 * Match a path pattern against the current pathname, reactively. Returns the
 * matched `{ params, path }` or null.
 */
export function useMatch(
  path: (() => string) | string
): () => { params: Record<string, string>; path: string } | null {
  const location = useLocation();
  return createMemo(() =>
    matchPath(typeof path === 'function' ? path() : path, location.pathname)
  );
}

/**
 * Read/write the current query string. Returns `[params, setParams]`: `params`
 * is a reactive accessor of the parsed query; `setParams` merges the given keys
 * (null deletes) and navigates. Matches the old router.
 */
export function useSearchParams(): readonly [
  () => Record<string, string>,
  (next: Record<string, string | null>, options?: NavigateOptions) => void,
] {
  const location = useLocation();
  const navigate = useNavigate();
  const params = createMemo(() => location.query);

  const setParams = (
    next: Record<string, string | null>,
    options?: NavigateOptions
  ) => {
    const current = new URLSearchParams(location.search);
    for (const [k, v] of Object.entries(next)) {
      if (v === null) current.delete(k);
      else current.set(k, v);
    }
    const search = current.toString();
    navigate(location.pathname + (search ? `?${search}` : ''), options);
  };

  return [params, setParams] as const;
}

/**
 * Stable accessor from any reactive source with deep-equal memoization. Pass a
 * `key` to select a nested property. Only re-triggers downstream when the value
 * (or selected field) actually changes.
 *
 * @example
 * const ws = select(store.activeWorkspace);        // whole object
 * const id = select(store.activeWorkspace, 'id');  // single field
 */
export function select<T, K extends string = never>(
  source: () => T,
  key?: K
): () => [K] extends [undefined] ? T : PathValue<T, K> {
  const equals = (a: any, b: any) => deepEqual(a, b);
  if (key !== undefined) {
    return createMemo(
      () => get(source() as any, key as any) as any,
      undefined,
      { equals }
    ) as any;
  }
  return createMemo(source, undefined, { equals }) as any;
}

/**
 * The current location as a reactive object: reading a property (pathname, etc.)
 * subscribes to location changes. Matches the old router's useLocation().
 */
export function useLocation(): RouterLocation {
  const { location } = useRouter();
  return new Proxy({} as RouterLocation, {
    get: (_t, key) => (location() as any)[key],
    has: (_t, key) => key in location(),
    ownKeys: () => Reflect.ownKeys(location() as object),
    getOwnPropertyDescriptor: (_t, key) =>
      Object.getOwnPropertyDescriptor(location(), key),
  });
}

export interface LinkNavigationOptions {
  /** Replace the current history entry instead of pushing a new one. */
  replace?: boolean;
  /** How this navigation is presented. Defaults to the Router's own setting. */
  transition?: TransitionMode;
  /**
   * Called with the resolved URL before navigating. Return false to leave the click
   * alone, for a section of the app that must load as a document (a different
   * bundle, a server-rendered admin area, a file route).
   */
  shouldNavigate?: (url: URL, anchor: HTMLAnchorElement) => boolean;
}

/**
 * A delegated click handler that turns plain `<a>` elements into client-side navigations.
 *
 * `<Link>` covers the links an app writes as JSX. This covers the ones it doesn't own:
 * markdown or CMS HTML dropped in through `innerHTML`, where there is no component to
 * bind to and the anchors arrive as prerendered text. Put it on the container and every
 * link inside it navigates without reloading the document:
 *
 * ```tsx
 * const onClick = useLinkNavigation();
 * <article onClick={onClick} innerHTML={doc.html} />
 * ```
 *
 * The anchors stay real anchors: middle-click, right-click -> open in new tab, "copy
 * link address" and crawlers all keep working, because the element is untouched and only
 * a plain left-click is intercepted.
 *
 * Left alone: modified clicks, anything but the primary button, an already-prevented
 * event, `target`, `download`, `rel="external"`, a non-http scheme (`mailto:`, `tel:`),
 * another origin, and a hash pointing inside the current page, that last one is the
 * browser's scroll, and hijacking it breaks in-page anchors.
 */
/**
 * The address a click on `anchor` should route to, or null when the browser should have it:
 * a modified or non-primary click, an already-prevented event, `target`, `download`,
 * `rel="external"`, a non-http scheme, another origin, or a hash inside the current page.
 * One rule for `<Link>` and `useLinkNavigation`, so the two never disagree.
 */
function routedUrl(event: MouseEvent, anchor: HTMLAnchorElement | null): URL | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  if (!anchor || !anchor.getAttribute('href')) return null;
  if (anchor.target && anchor.target !== '_self') return null;
  if (anchor.hasAttribute('download')) return null;
  if (/(^|\s)external(\s|$)/.test(anchor.getAttribute('rel') ?? '')) return null;
  // `anchor.href` is resolved against the document, so a relative `./guide` from
  // prerendered markdown lands on the right absolute path.
  const url = new URL(anchor.href);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.origin !== window.location.origin) return null;
  if (url.hash && url.pathname === window.location.pathname && url.search === window.location.search) return null;
  return url;
}

export function useLinkNavigation(
  options: LinkNavigationOptions = {},
): (event: MouseEvent) => void {
  const ctx = useContext(RouterContext);

  return (event: MouseEvent): void => {
    if (!ctx) return;
    const anchor = (event.target as Element | null)?.closest?.('a') as HTMLAnchorElement | null;
    const url = routedUrl(event, anchor);
    if (!url || !anchor) return;
    if (options.shouldNavigate && !options.shouldNavigate(url, anchor)) return;

    event.preventDefault();
    pendingTransitionMode = options.transition;
    ctx.router.navigate(url.pathname + url.search + url.hash, { replace: options.replace });
  };
}

/**
 * A function that navigates, for use outside a `Link`.
 *
 * Reach for it after an action rather than for a plain link: a form that redirects on
 * success, a guard that bounces an unauthenticated visitor. Prefer `Link` for anything a
 * visitor clicks, since an anchor is what middle-click, copy-link and a crawler expect.
 *
 * Navigation is a no-op during a server render, for the reason `useRouter` explains.
 *
 * @example
 * ```ts
 * const navigate = useNavigate();
 * await save(form);
 * navigate(`/posts/${id}`, { replace: true });
 * ```
 */
export function useNavigate(): (
  to: string,
  options?: NavigateOptions & { transition?: TransitionMode },
) => void {
  // useRouter is SSR-safe (returns a no-op stub on the server when the context is
  // detached), so navigation degrades to a no-op during SSR and only throws on
  // genuine client-side misuse outside <Router>.
  const { router } = useRouter();
  return (to, options) => {
    // Handed to the Router's subscriber, which runs synchronously inside the call
    // below and clears it. `transition: 'none'` on one navigation leaves the router's
    // own setting alone for the next.
    pendingTransitionMode = options?.transition;
    router.navigate(to, options);
  };
}

/**
 * The resolved data for the nearest route that declared a `data` loader. Always
 * returns a callable accessor (matching the old router): it suspends under
 * <Suspense> while loading and yields undefined when no ancestor declared data.
 */
export function useRouteData<T = any>(): () => T | undefined {
  const acc = useContext(RouteDataContext) as (() => T | undefined) | undefined;
  return acc ?? (() => undefined);
}

// Link

type MaybeAccessor<T> = T | (() => T);
const read = <T,>(v: MaybeAccessor<T> | undefined): T | undefined =>
  typeof v === 'function' ? (v as () => T)() : v;

export interface LinkProps {
  href: MaybeAccessor<string>;
  replace?: MaybeAccessor<boolean>;
  /** Override active state. Defaults to current pathname === href. */
  active?: MaybeAccessor<boolean>;
  class?: MaybeAccessor<string>;
  className?: MaybeAccessor<string>;
  /** Class added while the link is active. */
  activeClass?: MaybeAccessor<string>;
  slot?: string;
  children?: any;
  /**
   * Start loading the target route's code when the pointer reaches the link, it gets focus, or
   * a finger touches it, so the click finds it ready. Code only: its data loads on navigation.
   * Default true.
   */
  preload?: boolean;
  /**
   * Everything else is forwarded onto the `<a>`: id, style, title, aria-*,
   * data-*, event handlers. Typed openly because the forwarding is
   * allow-by-default: a prop this interface forgot still reaches the DOM, and
   * refusing it here would only mean the type disagreeing with the runtime.
   */
  [key: string]: unknown;
}

// Props Link handles itself, so they aren't blindly forwarded as <a> attributes.
const LINK_OWN_PROPS = new Set([
  'href',
  'preload',
  'slot',
  'class',
  'className',
  'active',
  'activeClass',
  'replace',
  'children',
]);

/** Puts the author's attributes and event handlers on `el`, leaving out the props in `own`. */
function forwardAttributes(el: any, props: Record<string, unknown>, own: ReadonlySet<string>): void {
  // Keys, not entries: `Object.entries` reads every prop, and `children` is a getter
  // that builds fresh nodes per access. Under hydration that discarded first build
  // consumes the server's nodes, so the component's own read produced a second copy of
  // them, a duplicated logo and pager on every prerendered page.
  const inBrowser = typeof el.addEventListener === 'function';
  for (const k of Object.keys(props)) {
    if (own.has(k)) continue;
    if (/^on[A-Z]/.test(k)) {
      // Before the component's own listener, so a handler can cancel the event.
      if (inBrowser) el.addEventListener(k.slice(2).toLowerCase(), (event: Event) => (props[k] as ((event: Event) => void) | undefined)?.(event));
      continue;
    }
    // Compiled props are getters, and an accessor may be passed as is: followed in a browser
    // either way, read once for the server's markup.
    const apply = () => {
      const given = props[k];
      const value = typeof given === 'function' ? (given as () => unknown)() : given;
      if (value == null || (value === false && value !== given)) el.removeAttribute?.(k);
      else setAttribute(el, k, String(value));
    };
    if (inBrowser) createEffect(apply);
    else apply();
  }
}

/**
 * An anchor that navigates without a full page load.
 *
 * Renders a real `<a href>`, so middle-click, copy-link, and a crawler all behave. A
 * plain left click is intercepted and routed instead.
 *
 * Active state defaults to the current pathname matching `href`, and `activeClass` is
 * added while it holds. Override `active` when a section link should stay lit for its
 * children.
 *
 * @example
 * ```ts
 * html`<${Link} href="/about" activeClass="current">About</${Link}>`;
 * ```
 */
export function Link(props: LinkProps) {
  const ctx = useContext(RouterContext);


  const navigate = () =>
    ctx!.router.navigate(read(props.href) ?? '', { replace: read(props.replace) });

  // createNativeElement branches on isServer() -> a real ServerNode <a> (serialized as a true
  // element, not an escaped string) on the server, a real DOM <a> on the client.
  const a = createNativeElement('a') as any;
  setAttribute(a, 'href', read(props.href) ?? '');
  if (props.slot) setAttribute(a, 'slot', read(props.slot) as string);

  // Forward any other author attributes (data-*, aria-*, style, id, title, role, ...)
  // onto the <a>, the way <ActionForm> does. Without this a component composed via
  // `as={Link}` (polymorphic) silently loses its styling hooks: e.g. @fluixi-ui
  // parts carry `data-*` slots + inline styles that would otherwise be dropped, so
  // the element renders unstyled. Own-props handled elsewhere are skipped:
  // href/slot above, class/className/active/activeClass in the effect, and
  // children/replace by navigation.
  forwardAttributes(a, props, LINK_OWN_PROPS);

  // Client only (ServerNode has no addEventListener). Direct listener (not delegated) so
  // preventDefault reliably blocks navigation.
  if (typeof a.addEventListener === 'function' && ctx && props.preload !== false) {
    const intent = () => ctx.preload(read(props.href) ?? '');
    for (const type of ['pointerenter', 'focus', 'touchstart']) a.addEventListener(type, intent, { passive: true });
  }

  if (typeof a.addEventListener === 'function') {
    a.addEventListener('click', (e: MouseEvent) => {
      // No router above this link: let the browser follow it rather than cancel the click
      // and go nowhere. An address on another site, a new tab or a download is the
      // browser's too: routing it would go nowhere.
      if (!ctx || !routedUrl(e, a as HTMLAnchorElement)) return;
      e.preventDefault();
      navigate();
    });
  } else {
    // Server: set the static class so the markup matches the client's first render.
    const base = (read(props.className ?? props.class) ?? '') as string;
    if (base) setAttribute(a, 'class', base);
  }

  // Client only: keep href + active class in sync with reactive props / location.
  // (Skipped on the server: `a` is a ServerNode without these DOM setters; the static
  // href/class were set above.)
  if (typeof a.addEventListener === 'function') {
    createEffect(() => {
      const href = read(props.href) ?? '';
      a.setAttribute('href', href);
      const base = read(props.className ?? props.class) ?? '';
      const activeClass = read(props.activeClass) ?? '';
      const active = read(props.active) ?? ctx?.location().pathname === href;
      a.className = [base, active ? activeClass : ''].filter(Boolean).join(' ');
    });
  }

  const linkChildren = props.children; // read once (getter builds fresh nodes per access)
  if (linkChildren != null) insert(a, linkChildren as any);
  return a;
}

/** Alias for {@link Link}. */
export const A = Link;

import type { Action } from './data.js';
import { onRevalidate } from './data.js';

// `ref` stays out: read as an attribute it would be called without the form.
const FORM_OWN_PROPS = new Set(['action', 'method', 'class', 'className', 'children', 'ref']);

export interface ActionFormProps {
  /** The action to run on submit (typically wrapping a `"use server"` function). */
  action: Action<any, any>;
  /** Extra class on the <form>. */
  class?: string;
  children?: any;
  [key: string]: any;
}

/**
 * A `<form>` wired to a router action: on submit it builds `FormData` from the form and calls
 * `action(formData)` (which tracks submission state via `useSubmission`), without a full
 * page navigation. The markup carries `method="post"` + `action={action.url}`, the page itself
 * with the action's name, so before JavaScript has run the browser posts the form there and
 * the server runs the action and renders the page with its submission.
 *
 *   <ActionForm action={save}>
 *     <input name="title" />
 *     <button>Save</button>
 *   </ActionForm>
 *
 * It sends what the fields hold and checks nothing. For a form whose fields are validated
 * first, use `@fluixi-ui/form`'s `Form` with an `action`.
 */
export function ActionForm(props: ActionFormProps) {
  const action = props.action;
  const url = (action as any).url ?? '';

  // createNativeElement/setAttribute branch on isServer(), so this builds a real ServerNode
  // <form> on the server (serialized as a true element, not an escaped string) and a real
  // DOM <form> on the client: hydration reuses the same element.
  const form = createNativeElement('form') as any;
  if (url) setAttribute(form, 'action', url);
  const inBrowser = typeof form.addEventListener === 'function';
  const apply = () => {
    setAttribute(form, 'method', String(read(props.method) ?? 'post'));
    const cls = read(props.className ?? props.class); // compiler passes class -> className
    if (cls) setAttribute(form, 'class', String(cls));
    else form.removeAttribute?.('class');
  };
  if (inBrowser) createEffect(apply);
  else apply();
  forwardAttributes(form, props, FORM_OWN_PROPS);

  // Client only (ServerNode has no addEventListener). Direct listener so preventDefault
  // reliably blocks the native submit/navigation. Fields are passed as a plain object so
  // a `"use server"` action (JSON RPC) gets them unchanged. (File uploads are a follow-up.)
  if (inBrowser) {
    form.addEventListener('submit', (e: Event) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      const data: Record<string, any> = {};
      new FormData(form).forEach((v, k) => {
        data[k] = v;
      });
      Promise.resolve((action as any)(data)).catch(() => {
        /* error is captured in the submission state via useSubmission */
      });
    });
  }

  // Read children ONCE: the compiler emits `get children()` as a getter that builds fresh
  // nodes on every access, so reading it twice (here + the null check) created a duplicate
  // set: under hydration that meant two <input>s in the form.
  const children = props.children;
  if (children != null) insert(form, children as any);
  return form;
}

// Hydration preload

/**
 * Download the lazy component chunks for the route(s) matching `pathname` and resolve when
 * they're all loaded. Await this before hydrating: once each matched lazy file-route is
 * resolved it renders synchronously on the first pass (no Suspense fallback, no late
 * re-render), so hydration adopts the server DOM in place instead of building a duplicate
 * subtree next to it. No-op for routes with no lazy components. Safe to call when the URL
 * matches nothing (resolves immediately).
 */
export async function preloadRoutes<C = any>(
  routes: RouteDefinition<C>[],
  pathname: string,
): Promise<void> {
  const match = matchRoutes(routes, pathname);
  if (!match) return;
  const loads: Promise<unknown>[] = [];
  for (const m of match.matched) {
    const c = m.component as { preload?: () => Promise<unknown> } | undefined;
    if (c && typeof c.preload === 'function') loads.push(c.preload());
  }
  await Promise.all(loads);
}

/** What a route's `routePreload` receives: the target's params, merged, and its location. */
export interface RoutePreloadArgs {
  params: Record<string, string>;
  location: { pathname: string; search: string; query: Record<string, string> };
}

/**
 * Runs the `routePreload` of every route that `href` matches, which warms the cache entries its
 * `routeData` will read: on intent, before the click. Resolves when they settle, failures
 * included; undefined when no matched route preloads.
 */
export function preloadRouteData<C = any>(routes: RouteDefinition<C>[], href: string): Promise<void> | undefined {
  const [path = '', search = ''] = href.split('#')[0]!.split(/(?=\?)/);
  const match = matchRoutes(routes, path);
  if (!match) return undefined;
  const hooks = match.matched
    .map((m) => (m.route.meta as { routePreload?: (args: RoutePreloadArgs) => unknown } | undefined)?.routePreload)
    .filter((hook): hook is (args: RoutePreloadArgs) => unknown => typeof hook === 'function');
  if (!hooks.length) return undefined;
  const args: RoutePreloadArgs = {
    params: { ...(match.params ?? {}) },
    location: { pathname: path, search, query: Object.fromEntries(new URLSearchParams(search)) },
  };
  // Only warms the cache: a failure here is the page's to report when it loads.
  return Promise.allSettled(hooks.map((hook) => Promise.resolve().then(() => hook(args)))).then(() => undefined);
}

// Re-exports

export {
  createMemoryHistory,
  createBrowserHistory,
  matchRoutes,
  matchPath,
} from '@fluixi/router';
export type {
  RouteDefinition,
  RouteMatch,
  MatchedRoute,
  RouterLocation,
  NavigateOptions,
  HistoryAdapter,
} from '@fluixi/router';

// Action/cache/lazy layer is orthogonal to routing: re-export so a route file can
// swap its import path wholesale. (Routing hooks above are the router ones.)
export {
  cache,
  action,
  revalidate,
  createAsync,
  useSubmission,
  useSubmissions,
  useAction,
} from './data.js';
export type {
  RouteDataArgs,
  RouteLoadFunc,
  Action,
  ActionOptions,
  CacheOptions,
  Submission,
  CacheFn,
} from './data.js';
export { redirect, isRouteRedirect, RouteRedirect, REDIRECT_STATUSES, type RedirectStatus } from './redirect.js';
export { lazy } from '../render/lazy.js';
// Navigation presentation. The router owns the integration; these are exported for
// apps that need to ask what the environment supports.
export {
  supportsViewTransitions,
  prefersReducedMotion,
  type TransitionMode,
} from './transition.js';
// Carried over from the barrel this replaced; route codegen imports it from here.
export { runWithOwner } from '@fluixi/reactive/signal';

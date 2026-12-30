/**
 * @module @fluixi/core/router/data
 */

import {
  createResource,
  createSignal,
  type Accessor,
  type Setter,
  Resource
} from '@fluixi/reactive/signal';

import { currentResourceCache, type ResourceCache } from '@fluixi/reactive/signal';
import { keepFor, noteRead, onWrite } from '@fluixi/reactive/query';

import { getRequestContext, getServerData } from '@fluixi/dom';
import { useContext, createContext } from '../context/context.js';

// TYPES

export type CacheFn<T, Args extends any[]> = (
  ...args: Args
) => Promise<T> | T | undefined;

export interface Action<T, Args extends any[]> {
  (...args: Args): Promise<T>;
  /**
   * Where a form posts this action when JavaScript has not run: the page itself, with
   * `?_action=<name>`, plus the arguments bound with `with`. The server runs the action and
   * renders the page with its submission.
   */
  url?: string;
  with?: (args: any)=> Action<T, Args>;
}

export interface Submission<T, Args extends any[]> {
  input: Args;
  result?: T;
  error?: any;
  pending: boolean;
  clear: () => void;
  retry: () => void;
}

// CACHE (QUERY) SYSTEM

export interface CacheOptions {
  /** Milliseconds a value stays fresh. Default: until revalidated. */
  ttl?: number;
  /** Milliseconds an entry stays once nobody reads it, never less than `ttl`. Default five minutes. Browser only. */
  gcTime?: number;
  /**
   * Once stale, return the old value at once and refresh in the background; the routes on
   * screen then load again and pick up the new one. Default true.
   */
  staleWhileRevalidate?: boolean;
  /** Where entries live. Defaults to the request's cache on the server and the page's in a browser. */
  cache?: ResourceCache;
}

// Mounted route layers: each refetches its data when something is revalidated.
const revalidationListeners = new Set<() => void>();

/** @internal: the router registers each layer's refetch here. */
export function onRevalidate(listener: () => void): () => void {
  revalidationListeners.add(listener);
  return () => void revalidationListeners.delete(listener);
}

const reloadMounted = () => {
  for (const listener of [...revalidationListeners]) listener();
};

// One reload for everything dropped or written in the same task.
let reloadQueued = false;
const queueReload = () => {
  if (reloadQueued) return;
  reloadQueued = true;
  queueMicrotask(() => {
    reloadQueued = false;
    reloadMounted();
  });
};

// Names made with `cache()`, and the stores whose writes are followed: an entry written by
// `update` or `updateQueries` reloads the routes on screen, so they show the written value.
const cacheNames = new Set<string>();
const followed = new WeakSet<ResourceCache>();
function followWrites(store: ResourceCache): void {
  if (followed.has(store)) return;
  followed.add(store);
  onWrite(store, (key) => {
    const name = key.slice(0, key.indexOf(':'));
    if (cacheNames.has(name)) queueReload();
  });
}
// Hot reload calls it when a route's `routeData` changes (`@fluixi/dom/hot`), by a global key
// so neither package imports the other.
(globalThis as Record<symbol, unknown>)[Symbol.for('fluixi.hot.reloadRouteData')] = reloadMounted;

/**
 * A function whose results are kept by name and arguments: route data that should not be
 * fetched again on every visit.
 *
 * Readers of the same key share one request in flight. Entries live in the request's cache on
 * the server, so visitors never share one, and in the page's cache in a browser.
 *
 * @example
 * ```ts
 * const organisations = cache(() => api.get('/api/v1/organizations'), 'orgs', { ttl: 30_000 });
 * export const routeData = () => organisations();
 * // after a change:
 * revalidate('orgs');
 * ```
 */
export function cache<T, Args extends any[]>(
  fn: (...args: Args) => Promise<T> | T,
  name: string,
  options: CacheOptions = {}
): (...args: Args) => Promise<T> {
  const { ttl = Infinity, staleWhileRevalidate = true } = options;
  const keep = keepFor(options.gcTime, ttl);
  cacheNames.add(name);
  return (...args: Args): Promise<T> => {
    const store = options.cache ?? currentResourceCache();
    const key = name + ':' + JSON.stringify(args);
    const fetchFresh = (): Promise<T> => {
      const running = store.inflight.get(key) as Promise<T> | undefined;
      if (running) return running;
      // A request dropped while it ran no longer writes: a newer one owns the key.
      const current = () => store.inflight.get(key) === promise;
      const promise: Promise<T> = Promise.resolve(fn(...args)).then(
        (value) => {
          if (current()) {
            store.set(key, { value, timestamp: Date.now() });
            store.inflight.delete(key);
          }
          return value;
        },
        (error) => {
          if (current()) store.inflight.delete(key);
          throw error;
        }
      );
      store.inflight.set(key, promise);
      return promise;
    };

    noteRead(store, key, keep);
    followWrites(store);
    const hit = store.get(key);
    if (hit && (ttl === Infinity || Date.now() - hit.timestamp <= ttl)) return Promise.resolve(hit.value as T);
    if (hit && staleWhileRevalidate) {
      // The page gets the old value now; when the new one lands, the routes load again from it.
      fetchFresh().then(queueReload, () => undefined);
      return Promise.resolve(hit.value as T);
    }
    return fetchFresh();
  };
}

/**
 * Drops cached entries, by name (`'orgs'` matches every `orgs:` key), several names, or a
 * predicate, then loads the data of the routes on screen again. What is still cached is
 * served from the cache, so only the dropped entries are fetched.
 */
export function revalidate(
  key: string | string[] | ((key: string) => boolean),
  store?: ResourceCache
): void {
  const names = typeof key === 'string' ? [key] : Array.isArray(key) ? key : null;
  drop(names ?? (key as (k: string) => boolean), store ?? currentResourceCache());
  // The other tabs of this site cache the same data in their own pages. A predicate cannot
  // travel, and a cache passed in by hand is not theirs, so only names on the page cache go.
  if (names && !store) tellOtherTabs(names);
}

function drop(what: string[] | ((key: string) => boolean), store: ResourceCache): void {
  const matches = Array.isArray(what) ? (k: string) => what.some((n) => k === n || k.startsWith(n + ':')) : what;
  for (const k of [...store.keys()]) if (matches(k)) store.delete(k);
  queueReload();
}

// Other tabs hear a write to this key through the `storage` event, which a browser fires in
// every other tab of the origin and never in the one that wrote. The value changes each time
// (`at`), or a repeat of the same names would not fire.
const TABS_KEY = 'fluixi:revalidate';

function tellOtherTabs(names: string[]): void {
  try {
    localStorage.setItem(TABS_KEY, JSON.stringify({ names, at: Date.now() + Math.random() }));
  } catch {
    /* no storage here (server, private mode): the other tabs refresh on their own schedule */
  }
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', (event: StorageEvent) => {
    if (event.key !== TABS_KEY || !event.newValue) return;
    try {
      const names = (JSON.parse(event.newValue) as { names?: unknown }).names;
      if (Array.isArray(names) && names.every((n) => typeof n === 'string')) drop(names, currentResourceCache());
    } catch {
      /* not ours */
    }
  });
}

// `@fluixi/api/client` applies `x-fx-revalidate` through this, without importing the router.
(globalThis as Record<symbol, unknown>)[Symbol.for('fluixi.revalidate')] = (names: string[]) => revalidate(names);

// ASYNC DATA PRIMITIVES

/**
 * Create an async resource from a promise or cache function
 */
export function createAsync<T, S extends any = true>(
  fetcher: (source: S) => Promise<T> | T,
  source?: () => S
):  Resource<S> {
  const [data] = createResource(source || (() => true as S) as any, fetcher as any);
  return data as Resource<S>;
}

// ACTIONS

/** The query parameters a form posted without JavaScript names its action and bound arguments in. */
const ACTION_PARAM = '_action';
const ACTION_ARGS_PARAM = '_args';

/**
 * What the server ran for a form posted without JavaScript: on the request's locals while the
 * page renders, then in the page data, so the browser starts from the same submission.
 */
const POSTED_SUBMISSION = '__fx_action';

/** A submission the server ran, as it travels to the page. */
interface PostedSubmission {
  name: string;
  input: unknown;
  result?: unknown;
  error?: { message: string; status?: number; code?: string };
}

/**
 * Every named action, by name, for the server to run a posted form. On `globalThis`: a server
 * bundle and the `@fluixi/start` that answers the request each load their own copy of this module.
 */
const ACTIONS = Symbol.for('fluixi.actions');
type RegisteredAction = { fn: (...args: any[]) => unknown; submit: (...args: any[]) => Promise<unknown> };
function actionRegistry(): Map<string, RegisteredAction> {
  return ((globalThis as Record<symbol, unknown>)[ACTIONS] ??= new Map()) as Map<string, RegisteredAction>;
}

const NAME = Symbol('action name');

function actionHref(name: string, bound?: { args: unknown }): string {
  const query = `?${ACTION_PARAM}=${encodeURIComponent(name)}`;
  return bound ? `${query}&${ACTION_ARGS_PARAM}=${encodeURIComponent(JSON.stringify(bound.args))}` : query;
}

/** The submission a posted form left for `name`, as the page shows it. */
function postedSubmission<T, Args extends any[]>(
  posted: PostedSubmission | undefined,
  name: string,
  set: Setter<Submission<T, Args> | undefined>,
): Submission<T, Args> | undefined {
  if (!posted || posted.name !== name) return undefined;
  const input = posted.input as Args;
  const submission: Submission<T, Args> = {
    input,
    pending: false,
    clear: () => set(undefined),
    retry: () => {
      const action = actionRegistry().get(name);
      if (action) void action.submit(input).catch(() => {});
    },
  };
  if (posted.error) submission.error = Object.assign(new Error(posted.error.message), posted.error);
  else submission.result = posted.result as T;
  return submission;
}

// Per request on the server: a module-level signal there would carry one visitor's submission
// into the next visitor's page.
const requestSubmissions = new WeakMap<object, Map<string, [Accessor<any>, Setter<any>]>>();

const submissionState = new Map<
  string,
  [
    Accessor<Submission<any, any> | undefined>,
    Setter<Submission<any, any> | undefined>
  ]
>();

function getSubmissionSignal<T, Args extends any[]>(url: string) {
  const ctx = getRequestContext();
  if (ctx) {
    let signals = requestSubmissions.get(ctx);
    if (!signals) requestSubmissions.set(ctx, (signals = new Map()));
    if (!signals.has(url)) {
      const posted = (ctx.event?.locals as Record<string, unknown> | undefined)?.[POSTED_SUBMISSION] as PostedSubmission | undefined;
      const [read, write] = createSignal<Submission<T, Args> | undefined>(undefined);
      const seed = postedSubmission<T, Args>(posted, url, write);
      if (seed) {
        write(() => seed);
        ctx.data.set(POSTED_SUBMISSION, posted);
      }
      signals.set(url, [read, write]);
    }
    return signals.get(url)! as [
      Accessor<Submission<T, Args> | undefined>,
      Setter<Submission<T, Args> | undefined>
    ];
  }
  if (!submissionState.has(url)) {
    const [read, write] = createSignal<Submission<T, Args> | undefined>(undefined);
    const seed = postedSubmission<T, Args>(getServerData()?.[POSTED_SUBMISSION] as PostedSubmission | undefined, url, write);
    if (seed) write(() => seed);
    submissionState.set(url, [read, write]);
  }
  return submissionState.get(url)! as [
    Accessor<Submission<T, Args> | undefined>,
    Setter<Submission<T, Args> | undefined>
  ];
}

/**
 * Every call of an action, by action name: the ones in flight and the ones that failed.
 * `submissionState` above keeps only the latest call, so two calls at once overwrote each
 * other; this list is what an optimistic UI renders from.
 */
const submissionsState = new Map<string, [Accessor<Submission<any, any>[]>, Setter<Submission<any, any>[]>]>();

function getSubmissionsSignal<T, Args extends any[]>(url: string) {
  if (!submissionsState.has(url)) submissionsState.set(url, createSignal<Submission<any, any>[]>([]));
  return submissionsState.get(url)! as unknown as [Accessor<Submission<T, Args>[]>, Setter<Submission<T, Args>[]>];
}

/**
 * Create a server action
 */
export interface ActionOptions<T> {
  /**
   * Cache names this action changes (`['orgs']`), or a function of its result that returns
   * them. They are revalidated when it succeeds, so the routes on screen show the change.
   */
  invalidates?: string[] | ((result: T) => string[]);
}

export function action<T, Args extends any[]>(
  fn: (...args: Args) => Promise<T> | T,
  name?: string,
  options: ActionOptions<T> = {}
): Action<T, Args> {
  return createAction(fn, name || fn.name || 'action', options);
}

function createAction<T, Args extends any[]>(
  fn: (...args: Args) => Promise<T> | T,
  actionUrl: string,
  options: ActionOptions<T>,
  bound?: { args: unknown },
): Action<T, Args> {

  const submit = async (...args: Args): Promise<T> => {
    // What the submission shows as its input: the argument, or all of them when there are
    // several. Every argument reaches `fn` either way.
    const input = (args.length > 1 ? args : args[0]) as unknown as Args;
    const [, setSubmission] = getSubmissionSignal<T, Args>(actionUrl);
    const [, setSubmissions] = getSubmissionsSignal<T, Args>(actionUrl);

    // This call's entry in the list: replaced, never mutated, so readers see each change.
    let entry: Submission<T, Args>;
    const drop = () => setSubmissions((list) => list.filter((s) => s !== entry));
    const settle = (next: Submission<T, Args>) => {
      setSubmissions((list) => list.map((s) => (s === entry ? next : s)));
      entry = next;
    };

    // Reset state
    const clear = () => {
      setSubmission(undefined);
      drop();
    };
    const retry = () => {
      drop();
      return submit(...args);
    };

    entry = {
      input,
      pending: true,
      clear,
      retry,
    };
    setSubmission(entry);
    setSubmissions((list) => [...list, entry]);

    try {
      const result = await fn(...args);

      setSubmission({
        input,
        result,
        pending: false,
        clear,
        retry,
      });
      // Done: the result is in whatever the page reads now, so the call leaves the list.
      drop();
      const stale = typeof options.invalidates === 'function' ? options.invalidates(result) : options.invalidates;
      if (stale?.length) revalidate(stale);

      return result;
    } catch (error) {
      const failed: Submission<T, Args> = {
        input,
        error,
        pending: false,
        clear,
        retry,
      };
      setSubmission(failed);
      // Failed: it stays, with its error, until retried or cleared.
      settle(failed);
      throw error;
    }
  };

  (submit as any)[NAME] = actionUrl;
  (submit as any).url = actionHref(actionUrl, bound);
  (submit as any).with = (args: any) =>
    createAction((...a: any[]) => (fn as any)(args, ...a), actionUrl, options, { args });
  // A bound copy is not registered: the server binds the posted `_args` to the action itself.
  if (!bound) actionRegistry().set(actionUrl, { fn, submit });

  return submit as any as Action<T, Args>;
}

function nameOf(actionFn: Action<any, any>): string {
  return (actionFn as any)[NAME] ?? actionFn.url!;
}

/**
 * Hook to track action submission state
 */
export function useSubmission<T, Args extends any[]>(
  actionFn: Action<T, Args>
): Accessor<Submission<T, Args> | undefined> {
  const [submission] = getSubmissionSignal<T, Args>(nameOf(actionFn));
  return submission;
}

/**
 * Every call of `actionFn` still in flight, and the ones that failed, oldest first. One entry
 * per call, so concurrent calls do not overwrite each other. A call that succeeds leaves the
 * list; one that fails stays with its `error` until `retry()` or `clear()`.
 *
 * The optimistic pattern: render the server's rows, then the pending entries mapped to the
 * same shape. When a call succeeds its entry goes and the server row takes its place; when it
 * fails it stops being pending, so it leaves the optimistic rows by itself.
 *
 * @example
 * ```tsx
 * const moves = useSubmissions(moveDeal);
 * const rows = $memo(() => [
 *   ...deals(),
 *   ...moves().filter((s) => s.pending).map((s) => ({ ...s.input, pending: true })),
 * ]);
 * ```
 */
export function useSubmissions<T, Args extends any[]>(actionFn: Action<T, Args>): Accessor<Submission<T, Args>[]> {
  const [submissions] = getSubmissionsSignal<T, Args>(nameOf(actionFn));
  return submissions;
}

/**
 * Hook to get action executor
 */
export function useAction<T, Args extends any[]>(
  actionFn: Action<T, Args>
): (...args: Args) => Promise<T> {
  return actionFn as any;
}

// ROUTE DATA

export interface RouteDataArgs {
  /**
   * Route params, either a reactive signal accessor (when called from the
   * router's createRoot during layout creation) or a plain snapshot object
   * (legacy / manual usage). Always normalise with:
   *   `const getParams = typeof args.params === 'function' ? args.params : () => args.params;`
   */
  params: Record<string, string> | (() => Record<string, string>);
  location:
    | { pathname: string; search: string }
    | (() => { pathname: string; search: string });
  /**
   * What the route's `routeDeps` export returned when this load started: app-wide values the
   * data depends on, such as the signed-in user. Key a `cache()` call by them.
   */
  deps?: unknown;
}

export type RouteLoadFunc = (
  args: RouteDataArgs,
  owner?: any,
  isCancelled?: () => boolean
) => any;

export const RouteDataContext = createContext<any>(undefined, 'route-data');

export const RouteDataProvider = RouteDataContext.Provider;

/**
 * Access the data returned by the nearest ancestor route's `routeData` export.
 *
 * Returns a stable accessor function. Call it to get the current route data:
 *
 *   const data = useRouteData<WorkspaceRouteData>();
 *   createEffect(() => console.log(data()?.workspace()));
 */
export function useRouteData<T>(): () => T | undefined {
  const ctx = useContext(RouteDataContext) as T | undefined;
  return typeof ctx === 'function' ? (ctx as any) : () => ctx;
}

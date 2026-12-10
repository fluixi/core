/**
 * `query`: a resource whose results are kept, by key, for a TTL.
 *
 * Fetches once and serves the cached result to later reads within the TTL; after it, the
 * next read fetches again, showing the stale value meanwhile unless `staleWhileRevalidate`
 * is off. Readers of the same key share one request in flight.
 *
 *   const workspace = query(workspaceId, (id) => api.get(`/workspaces/${id}`), {
 *     name: 'workspace',
 *     ttl: 5 * 60_000,
 *   });
 *   workspace();            // the value; suspends under <Suspense> on the first load
 *   workspace.stale;        // true while a background refetch runs
 *   workspace.invalidate(); // drop the entry and fetch again
 *
 * Where entries live is the cache's business (`ResourceCache`). By default: one cache per
 * request on the server, so visitors never share an entry or an in-flight fetch; the page in
 * a browser. Pass `cache` to keep them elsewhere, for instance a storage that survives a reload.
 *
 * A value fetched during the server render travels to the browser with the page, like a
 * plain resource's, and seeds the first read there instead of a second fetch.
 *
 * It runs on the live graph. Suspense needs no bookkeeping here: the accessor throws the
 * pending promise and the runtime finds the nearest boundary from the reading effect.
 */

import {
  createSignal,
  createEffect,
  onCleanup,
  batch,
  untrack,
} from './graph/compat.js';
import { getOwner } from './graph/runtime.js';
import { keepFor, onUnread, retain } from './collect.js';
import { defaultRetry, withRetry, type FetchInfo, type RetryOption } from './retry.js';
import { onRefresh, REFRESH_EVENTS, type RefreshEvent } from './refresh.js';
// Graph-agnostic SSR hooks, the same ones graph/resource.ts uses.
import {
  currentResourceCache,
  getServerData,
  nextResourceId,
  reportResourceData,
  trackResourcePromise,
  type ResourceCache,
} from './graph/ssr-hooks.js';
// Types only. The archive contributes no runtime here, which is the point.
import type { Setter, Resource, ResourceState } from './signal.js';

let _autoId = 0;

// ── Types ─────────────────────────────────────────────────────────────────────

export interface QueryOptions {
  /**
   * Cache lifetime in milliseconds.
   * Default: `Infinity`, data lives until `invalidate()` is called.
   */
  ttl?: number;
  /**
   * Milliseconds an entry stays once no mounted query reads it, never less than `ttl`. Default
   * five minutes; `Infinity` keeps it until it is invalidated. Browser only.
   */
  gcTime?: number;
  /**
   * When to fetch again a value past its `ttl`, or one that failed, while a query shows it: the
   * tab coming back into view, the network coming back. Default both; `[]` turns it off.
   */
  refreshOn?: readonly RefreshEvent[];
  /**
   * How many times to try a failed fetch again, waiting 1 s, 2 s, 4 s and so on (at most 30 s), or
   * a function of the attempt count and the error. A number never retries an error whose `status`
   * is 4xx. Default 2 in a browser, 0 in a server render.
   */
  retry?: RetryOption;
  /**
   * Cache namespace. Two calls that share the same `name` share their cache
   * entries. When omitted, each `query` call gets a
   * private cache isolated from all others.
   */
  name?: string;
  /**
   * When `true` (default), stale data is returned immediately while a
   * background re-fetch runs. The resource stays in `state='ready'` and
   * `stale=true` during revalidation, no loading skeleton.
   *
   * When `false`, a foreground re-fetch is triggered that sets
   * `state='refreshing'` (data is still visible but `loading=true`).
   */
  staleWhileRevalidate?: boolean;
  /** Where entries live. Defaults to the request's cache on the server and the page's in a browser. */
  cache?: ResourceCache;
  /** Carry the server-fetched value to the browser with the page. Default true. */
  transport?: boolean;
  /**
   * Other values the data depends on: the signed-in user, the active organisation. Each
   * combination is cached apart and a change reads (or fetches) its own entry. The fetcher
   * still receives only the source's key.
   */
  deps?: ReadonlyArray<() => unknown>;
}

export type Query<T> = Resource<T> & {
  /** `true` while serving stale data during a background re-fetch. */
  stale: boolean;
};

export interface QueryActions<T> {
  mutate: Setter<T | undefined>;
  /** Fetch again now, whatever the TTL. The current value stays visible. */
  refetch: () => void;
  /** Drop the entry for the current key and fetch again. */
  invalidate: () => void;
  /**
   * Writes the entry for the current key, so every query reading it shows `fn`'s result at once:
   * a change shown before the server confirms it. Returns `undo()`, which puts the old value back
   * unless the entry changed since (a fetch that landed wins).
   */
  update: (fn: (value: T | undefined) => T) => () => void;
}

/** One binding: the accessor, with the actions on it. */
export type QueryHandle<T> = Query<T> & QueryActions<T>;

// ── Brand symbols ─────────────────────────────────────────────────────────────
// Registry symbols, so every copy of every graph agrees on them without importing
// anything. graph/resource.ts stamps a resource with the same two.
const $SIGNAL = Symbol.for('signal');
const $RESOURCE = Symbol.for('resource');

/**
 * The abort controller of each request running in a cache. A request stops when its entry is
 * dropped or nobody reads it any more, so it no longer uses the network for nothing.
 */
const requestControllers = new WeakMap<ResourceCache, Map<string, AbortController>>();

/** Queries reading a cache hear of each write made by `update` or `updateQueries`, by key. */
const writeListeners = new WeakMap<ResourceCache, Set<(key: string) => void>>();

/** @internal For `cache()` in `@fluixi/core`: hears each write made by `update` or `updateQueries`. */
export function onWrite(cache: ResourceCache, listener: (key: string) => void): () => void {
  let listeners = writeListeners.get(cache);
  if (!listeners) writeListeners.set(cache, (listeners = new Set()));
  listeners.add(listener);
  return () => void listeners!.delete(listener);
}

/** Writes `next` to `key` and tells the queries reading it; returns the undo. */
function write(cache: ResourceCache, key: string, next: unknown): () => void {
  const before = cache.get(key);
  const written = { value: next, timestamp: before?.timestamp ?? Date.now() };
  const announce = () => {
    for (const listener of [...(writeListeners.get(cache) ?? [])]) listener(key);
  };
  cache.set(key, written);
  announce();
  return () => {
    if (cache.get(key) !== written) return;
    if (before) {
      cache.set(key, before);
      announce();
    } else cache.delete(key);
  };
}

function controllersOf(cache: ResourceCache): Map<string, AbortController> {
  let controllers = requestControllers.get(cache);
  if (controllers) return controllers;
  const map = new Map<string, AbortController>();
  requestControllers.set(cache, map);
  const stop = (key: string) => {
    const controller = map.get(key);
    if (!controller) return;
    map.delete(key);
    if (cache.inflight.has(key)) cache.inflight.delete(key);
    controller.abort();
  };
  cache.onDrop?.((key) => {
    if (key === null) for (const each of [...map.keys()]) stop(each);
    else stop(key);
  });
  onUnread(cache, stop);
  return map;
}

// ── Implementation ─────────────────────────────────────────────────────────────

/** Not keyed by a reactive value. */
export function query<T>(
  fetcher: (info: FetchInfo) => Promise<T> | T,
  options?: QueryOptions,
): QueryHandle<T>;

/**
 * Keyed by `source`: a new key reads its own entry, or fetches. A falsy source holds the
 * fetch, as for `resource`.
 */
export function query<T, S>(
  source: () => S | false | null | undefined,
  fetcher: (key: S, info: FetchInfo) => Promise<T> | T,
  options?: QueryOptions,
): QueryHandle<T>;

export function query<T, S = true>(
  sourceOrFetcher: (() => S | false | null | undefined) | ((info: FetchInfo) => Promise<T> | T),
  fetcherOrOptions?: ((key: S, info: FetchInfo) => Promise<T> | T) | QueryOptions,
  opts: QueryOptions = {},
): QueryHandle<T> {
  // ── Normalise overloads ──────────────────────────────────────────────────
  let sourceFn: () => S | false | null | undefined;
  let fetchFn: (key: S, info: FetchInfo) => Promise<T> | T;
  let options: QueryOptions;

  if (typeof fetcherOrOptions === 'function') {
    sourceFn = sourceOrFetcher as () => S;
    fetchFn = fetcherOrOptions;
    options = opts;
  } else {
    // No source: treat the first arg as fetcher, source = () => true
    sourceFn = () => true as unknown as S;
    const fetcher = sourceOrFetcher as (info: FetchInfo) => Promise<T> | T;
    fetchFn = (_key, info) => fetcher(info);
    options = (fetcherOrOptions as QueryOptions) ?? opts;
  }

  const {
    ttl = Infinity,
    name = `_auto_${_autoId++}`,
    staleWhileRevalidate = true,
  } = options;
  const keep = keepFor(options.gcTime, ttl);
  const refreshOn = options.refreshOn ?? REFRESH_EVENTS;
  const retry = options.retry ?? defaultRetry();

  const ns = name;
  const cache = options.cache ?? currentResourceCache();
  const controllers = controllersOf(cache);
  const inflight = cache.inflight;
  // The same transport as a plain resource: an id in creation order, matched on both sides.
  const ssrId = options.transport === false ? undefined : nextResourceId();
  const seed = ssrId !== undefined ? getServerData(ssrId) : undefined;

  const deps = options.deps ?? [];
  // Tracked inside the effect, untracked from invalidate().
  const depValues = () => deps.map((dep) => dep());
  const buildKey = (key: S, values: unknown[] = untrack(depValues)): string =>
    `${ns}:${JSON.stringify(key)}` + (deps.length ? `:${JSON.stringify(values)}` : '');

  const isFresh = (entry: { timestamp: number }): boolean =>
    ttl === Infinity || Date.now() - entry.timestamp <= ttl;

  // ── Reactive state ────────────────────────────────────────────────────────
  const [value,         setValue]         = createSignal<T | undefined>(undefined, { equals: false });
  const [resourceState, setResourceState] = createSignal<ResourceState>('unresolved', { equals: false });
  const [resourceError, setResourceError] = createSignal<any>(undefined,  { equals: false });
  const [pendingP,      setPendingP]      = createSignal<Promise<T> | undefined>(undefined, { equals: false });
  const [isStale,       setIsStale]       = createSignal(false);
  const [tick,          setTick]          = createSignal(0, { equals: false });

  const UNSET = Symbol('unset');
  let prevKey: S | typeof UNSET = UNSET;
  let flagRefetch   = false;
  let flagInvalidate = false;
  // Set while this handle deletes its own entry, so it does not also hear the drop.
  let droppingOwn = false;
  const dropOwn = (ck: string): void => {
    droppingOwn = true;
    try {
      cache.delete(ck);
    } finally {
      droppingOwn = false;
    }
  };

  // ── Fetch helper ──────────────────────────────────────────────────────────
  function doFetch(
    key: S,
    ck: string,
    background: boolean,
    isCancelled: () => boolean,
  ): void {
    // Attach to an in-flight request for the same key (dedup).
    const running = inflight.get(ck) as Promise<T> | undefined;
    if (running) {
      running.then(
        (v) => { if (!isCancelled()) settle(v, background); },
        (e) => { if (!isCancelled() && !background) fail(e); },
      );
      if (!background) {
        trackResourcePromise(running);
        setPendingP(running);
      }
      return;
    }

    // A request dropped while it ran no longer writes: a newer one owns the key.
    const current = () => inflight.get(ck) === promise;
    const controller = new AbortController();
    const done = () => {
      if (controllers.get(ck) === controller) controllers.delete(ck);
    };
    const promise: Promise<T> = withRetry(() => fetchFn(key, { signal: controller.signal }), controller.signal, retry).then(
      (v) => {
        done();
        if (current()) {
          cache.set(ck, { value: v, timestamp: Date.now() });
          inflight.delete(ck);
        }
        return v;
      },
      (e) => {
        done();
        if (current()) inflight.delete(ck);
        throw e;
      },
    );
    inflight.set(ck, promise);
    controllers.set(ck, controller);

    if (!background) {
      trackResourcePromise(promise); // server async SSR: collect & await
      setPendingP(promise);
      // No boundary bookkeeping here. The accessor throws the pending promise, and
      // the runtime's suspend handler finds the nearest boundary from the effect that
      // was reading. graph/resource.ts leaves it to the same path.
    }

    promise.then(
      (v) => { if (!isCancelled()) settle(v, background); },
      (e) => { if (!isCancelled() && !background) fail(e); },
    );
  }

  function settle(v: T, _background: boolean): void {
    if (ssrId !== undefined) reportResourceData(ssrId, v); // serialize for hydration
    batch(() => {
      setValue(() => v);
      setResourceState('ready');
      setIsStale(false);
      setPendingP(undefined);
      setResourceError(undefined);
    });
  }

  function fail(e: unknown): void {
    batch(() => {
      setResourceError(e);
      setResourceState('errored');
      setPendingP(undefined);
    });
  }

  // ── Main effect ───────────────────────────────────────────────────────────
  createEffect(() => {
    const key = sourceFn() as S | false | null | undefined;
    const values = depValues();
    tick(); // track manual triggers

    // Suspend fetch when source is falsy (mirrors createResource)
    if (key === false || key === null || key === undefined) {
      prevKey = UNSET;
      batch(() => {
        setResourceState('unresolved');
        setPendingP(undefined);
        setResourceError(undefined);
      });
      return;
    }

    const doRefetch   = flagRefetch;
    const doInvalidate = flagInvalidate;
    flagRefetch   = false;
    flagInvalidate = false;

    const ck = buildKey(key as S, values);

    // A value the server fetched for this page: the first read takes it as fresh.
    if (seed && prevKey === UNSET && !cache.get(ck)) cache.set(ck, { value: seed.value, timestamp: Date.now() });

    // Clear cache on explicit invalidate. `invalidate()` dropped the key already; a request
    // running now was started after it, by the handles that heard the drop, so it stays.
    if (doInvalidate && cache.get(ck)) dropOwn(ck);

    const keyChanged = prevKey === UNSET || (key as unknown) !== prevKey;
    prevKey = key as S;

    let cancelled = false;
    onCleanup(() => { cancelled = true; });
    // Read while this run lasts: the entry is not collected under a mounted query.
    onCleanup(retain(cache, ck, keep));
    // Back to the tab, or back online: a value past its ttl, or a failed fetch, is fetched again.
    onCleanup(onRefresh(refreshOn, () => {
      const entry = cache.get(ck);
      if (untrack(resourceState) === 'errored' || (entry && !isFresh(entry))) refetch();
    }));

    const cached = cache.get(ck) as { value: T; timestamp: number } | undefined;

    // ── Cache HIT (fresh) ─────────────────────────────────────────────────
    if (cached && isFresh(cached) && !doRefetch && !doInvalidate) {
      // Serve synchronously, no loading state, no fetch.
      if (ssrId !== undefined) reportResourceData(ssrId, cached.value);
      const cur = untrack(resourceState);
      if (cur !== 'ready' || untrack(value) !== cached.value) {
        batch(() => {
          setValue(() => cached!.value);
          setResourceState('ready');
          setIsStale(false);
          setResourceError(undefined);
        });
      }
      return;
    }

    // ── Cache HIT (stale) + staleWhileRevalidate ──────────────────────────
    if (cached && staleWhileRevalidate && !doInvalidate) {
      // Show stale value immediately, background-fetch new data.
      batch(() => {
        setValue(() => cached!.value);
        setResourceState('ready');
        setIsStale(true);
        setResourceError(undefined);
        setPendingP(undefined);
      });
      doFetch(key as S, ck, true /* background */, () => cancelled);
      return;
    }

    // ── No cache / invalidated / manual-refetch / SWR=false ──────────────
    // Show loading state (keeps current value visible during 'refreshing').
    const cur = untrack(resourceState);
    const isReload = cur === 'ready' || cur === 'refreshing';
    batch(() => {
      setResourceState(isReload ? 'refreshing' : 'pending');
      setResourceError(undefined);
      setIsStale(false);
    });
    doFetch(key as S, ck, false /* foreground */, () => cancelled);
  });

  // ── Resource accessor ─────────────────────────────────────────────────────
  // During 'pending': throw the pending promise -> Suspense shows skeleton.
  // During 'refreshing': return stale value (no Suspense regression).
  // During 'ready'/'errored': return value or throw error.
  const resource = (() => {
    const e = resourceError();
    if (e) throw e;
    const s = resourceState();
    if (s === 'pending') {
      const p = pendingP();
      if (p) throw p;
    }
    return value();
  }) as Query<T>;

  Object.defineProperty(resource, $RESOURCE, { value: true, enumerable: true });
  Object.defineProperty(resource, $SIGNAL,   { value: true, enumerable: true });

  Object.defineProperties(resource, {
    state:   { get: resourceState },
    loading: { get: () => { const s = resourceState(); return s === 'pending' || s === 'refreshing'; } },
    error:   { get: resourceError },
    latest:  { get: value },
    stale:   { get: isStale },
  });

  // ── Actions ───────────────────────────────────────────────────────────────
  const refetch = (): void => {
    flagRefetch = true;
    setTick(v => v + 1);
  };

  const invalidate = (): void => {
    const key = untrack(sourceFn);
    if (key !== null && key !== undefined && key !== false) {
      dropOwn(buildKey(key as S));
    }
    flagInvalidate = true;
    setTick(v => v + 1);
  };

  // ── Drops made elsewhere ──────────────────────────────────────────────────
  // An entry dropped by `revalidate`, `clearQueries` or another handle's `invalidate`
  // is fetched again here, the current value staying visible. Without it, a handle on screen
  // kept serving its old value until its own key changed.
  const unsubscribe = cache.onDrop?.((dropped) => {
    if (droppingOwn) return;
    const key = untrack(sourceFn);
    if (key === null || key === undefined || key === false) return;
    if (dropped !== null && dropped !== buildKey(key as S)) return;
    setTick(v => v + 1);
  });
  if (unsubscribe && getOwner()) onCleanup(unsubscribe);

  // A write to the entry this query shows, from any query: show the written value.
  const stopWrites = onWrite(cache, (written) => {
    const key = untrack(sourceFn);
    if (key === null || key === undefined || key === false || written !== buildKey(key as S)) return;
    const entry = cache.get(written);
    if (!entry) return;
    batch(() => {
      setValue(() => entry.value as T);
      setResourceState('ready');
      setResourceError(undefined);
    });
  });
  if (getOwner()) onCleanup(stopWrites);

  const update = (fn: (value: T | undefined) => T): (() => void) => {
    const key = untrack(sourceFn);
    if (key === null || key === undefined || key === false) return () => {};
    const ck = buildKey(key as S);
    const current = cache.get(ck);
    return write(cache, ck, fn(current ? (current.value as T) : untrack(value)));
  };

  return Object.assign(resource, { mutate: setValue, refetch, invalidate, update }) as QueryHandle<T>;
}

// ── Cache utilities ────────────────────────────────────────────────────────────

/**
 * Writes every entry of `name` with `fn(value, key)`, so the queries reading them show the result
 * at once: a deal changed in every list that holds it. `fn` returning the same value leaves an
 * entry alone. Returns one `undo()` for all of them, each put back unless it changed since.
 */
export function updateQueries<T>(name: string, fn: (value: T, key: string) => T, cache: ResourceCache = currentResourceCache()): () => void {
  const prefix = `${name}:`;
  const undos: (() => void)[] = [];
  for (const key of [...cache.keys()]) {
    if (!key.startsWith(prefix)) continue;
    const entry = cache.get(key);
    if (!entry) continue;
    const next = fn(entry.value as T, key);
    if (next !== entry.value) undos.push(write(cache, key, next));
  }
  return () => {
    for (const undo of undos.reverse()) undo();
  };
}

/**
 * Drops cached entries in the current scope: those of one `name`, or all of them. On a
 * logout or a workspace switch, so nothing fetched for the previous one is served.
 */
export function clearQueries(name?: string, cache: ResourceCache = currentResourceCache()): void {
  if (name === undefined) return cache.clear();
  const prefix = `${name}:`;
  // Requests still running count too: one may have been answered before the change.
  for (const key of new Set([...cache.keys(), ...cache.inflight.keys()])) if (key.startsWith(prefix)) cache.delete(key);
}

export { createDropListeners, createResourceCache, type ResourceCache, type ResourceCacheEntry } from './graph/ssr-hooks.js';

/** @internal For `cache()` in `@fluixi/core`: records a read so unused entries can be collected. */
export { keepFor, noteRead } from './collect.js';
export { queryPages, type QueryPagesHandle, type QueryPagesOptions } from './query-pages.js';
export type { FetchInfo, RetryOption } from './retry.js';
export type { RefreshEvent } from './refresh.js';

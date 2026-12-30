/**
 * Removes cache entries nobody reads. An entry is kept while a mounted query reads it, and for
 * `keep` milliseconds after its last read; then a sweep drops it. Only a page's cache is swept: a
 * server request's cache ends with the request.
 */
import { hasPage } from './graph/realm.js';
import type { ResourceCache } from './graph/ssr-hooks.js';

/** How long an unread entry stays by default: five minutes. */
export const DEFAULT_GC_TIME = 5 * 60_000;
const SWEEP_EVERY = 60_000;

/** How long an unread entry is kept: at least its lifetime, so an entry is never removed while still fresh. */
export function keepFor(gcTime: number = DEFAULT_GC_TIME, ttl: number = Infinity): number {
  return Number.isFinite(ttl) ? Math.max(gcTime, ttl) : gcTime;
}

interface Collector {
  readers: Map<string, number>;
  lastRead: Map<string, number>;
  keep: Map<string, number>;
  timer: ReturnType<typeof setInterval> | undefined;
}

const collectors = new WeakMap<ResourceCache, Collector>();
const unreadListeners = new WeakMap<ResourceCache, Set<(key: string) => void>>();

/** Calls `listener` with a key no mounted query reads any more. A query that reads it again at once (an effect running again) does not count as leaving. */
export function onUnread(cache: ResourceCache, listener: (key: string) => void): () => void {
  let listeners = unreadListeners.get(cache);
  if (!listeners) unreadListeners.set(cache, (listeners = new Set()));
  listeners.add(listener);
  return () => void listeners!.delete(listener);
}

function collectorOf(cache: ResourceCache): Collector | undefined {
  if (!hasPage()) return undefined;
  let collector = collectors.get(cache);
  if (!collector) {
    collector = { readers: new Map(), lastRead: new Map(), keep: new Map(), timer: undefined };
    collectors.set(cache, collector);
  }
  if (collector.timer === undefined) {
    const timer = setInterval(() => sweep(cache), SWEEP_EVERY);
    (timer as { unref?: () => void }).unref?.();
    collector.timer = timer;
  }
  return collector;
}

/** Records a read of `key`, to be kept `keep` ms once nobody reads it. */
export function noteRead(cache: ResourceCache, key: string, keep: number): void {
  const collector = collectorOf(cache);
  if (!collector) return;
  collector.lastRead.set(key, Date.now());
  collector.keep.set(key, Math.max(keep, collector.keep.get(key) ?? 0));
}

/** Marks `key` as read by a mounted reader until the returned release runs. */
export function retain(cache: ResourceCache, key: string, keep: number): () => void {
  const collector = collectorOf(cache);
  if (!collector) return () => {};
  noteRead(cache, key, keep);
  collector.readers.set(key, (collector.readers.get(key) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = (collector.readers.get(key) ?? 1) - 1;
    if (left > 0) collector.readers.set(key, left);
    else collector.readers.delete(key);
    collector.lastRead.set(key, Date.now());
    if (left > 0) return;
    queueMicrotask(() => {
      if (collector.readers.has(key)) return;
      for (const listener of [...(unreadListeners.get(cache) ?? [])]) listener(key);
    });
  };
}

/** Drops the entries no one reads whose time is up. Runs on its own every minute; exported for tests. */
export function sweep(cache: ResourceCache, now: number = Date.now()): void {
  const collector = collectors.get(cache);
  if (!collector) return;
  for (const key of [...cache.keys()]) {
    if (collector.readers.has(key) || cache.inflight.has(key)) continue;
    const keep = collector.keep.get(key) ?? DEFAULT_GC_TIME;
    const last = collector.lastRead.get(key) ?? cache.get(key)?.timestamp ?? now;
    if (now - last <= keep) continue;
    cache.delete(key);
    collector.lastRead.delete(key);
    collector.keep.delete(key);
  }
  // Forget keys whose entries went another way (cleared, dropped), so the maps do not grow.
  for (const key of [...collector.lastRead.keys()]) {
    if (!collector.readers.has(key) && cache.get(key) === undefined && !cache.inflight.has(key)) {
      collector.lastRead.delete(key);
      collector.keep.delete(key);
    }
  }
}

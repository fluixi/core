// @vitest-environment node
/**
 * Entries nobody reads are removed: after `gcTime` (five minutes by default), never before their
 * `ttl`, never while a mounted query reads them or a request for them runs, and only in a browser.
 * Before, every key ever read (each search, each page of a list) stayed until the page reloaded.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from './graph/runtime.js';
import { createResourceCache, setResourceCacheScope, type ResourceCache } from './graph/ssr-hooks.js';
import { query, type QueryOptions } from './query.js';
import { keepFor, sweep } from './collect.js';

const MINUTE = 60_000;
let cache: ResourceCache;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  cache = createResourceCache();
  setResourceCacheScope(() => cache);
});
afterEach(() => {
  setResourceCacheScope(null);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function mounted(name: string, options: QueryOptions = {}) {
  const dispose = createRoot((d) => {
    query(async () => 'v', { name, ...options });
    return d;
  });
  await vi.advanceTimersByTimeAsync(0);
  return dispose;
}
const has = (name: string) => [...cache.keys()].some((key) => key.startsWith(`${name}:`));

describe('collecting unread entries', () => {
  it('keeps an entry while it is read, and removes it gcTime after the last reader left', async () => {
    const dispose = await mounted('list');
    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    expect(has('list')).toBe(true);
    dispose();
    await vi.advanceTimersByTimeAsync(4 * MINUTE);
    expect(has('list')).toBe(true);
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    expect(has('list')).toBe(false);
  });

  it('never removes an entry before its ttl', async () => {
    (await mounted('stages', { ttl: 10 * MINUTE }))();
    await vi.advanceTimersByTimeAsync(7 * MINUTE);
    expect(has('stages')).toBe(true);
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(has('stages')).toBe(false);
  });

  it('keeps an entry for ever with gcTime: Infinity', async () => {
    (await mounted('forever', { gcTime: Infinity }))();
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(has('forever')).toBe(true);
  });

  it('counts every reader: the entry stays until the last one leaves', async () => {
    const first = await mounted('shared');
    const second = await mounted('shared');
    first();
    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    expect(has('shared')).toBe(true);
    second();
    await vi.advanceTimersByTimeAsync(6 * MINUTE);
    expect(has('shared')).toBe(false);
  });

  it('leaves a request in flight alone', () => {
    cache.set('busy:true', { value: 1, timestamp: Date.now() - 60 * MINUTE });
    cache.inflight.set('busy:true', new Promise(() => {}));
    sweep(cache, Date.now() + 60 * MINUTE);
    expect(has('busy')).toBe(true);
  });

  it('collects nothing outside a browser', async () => {
    vi.unstubAllGlobals();
    (await mounted('server'))();
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(has('server')).toBe(true);
  });

  it('keeps an entry at least its ttl, and gcTime when it has none', () => {
    expect(keepFor(undefined, 10 * MINUTE)).toBe(10 * MINUTE);
    expect(keepFor(undefined, 30_000)).toBe(5 * MINUTE);
    expect(keepFor(undefined, Infinity)).toBe(5 * MINUTE);
    expect(keepFor(Infinity, 30_000)).toBe(Infinity);
  });
});

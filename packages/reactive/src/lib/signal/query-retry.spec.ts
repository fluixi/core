// @vitest-environment jsdom
/**
 * A failed fetch is tried again (twice by default in a browser, waiting 1 s then 2 s), never for a
 * 4xx answer, and a request stops when its entry is dropped or nobody reads it any more.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from './graph/runtime.js';
import { createResourceCache, setResourceCacheScope, type ResourceCache } from './graph/ssr-hooks.js';
import { clearQueries, query, type QueryOptions } from './query.js';
import type { FetchInfo } from './retry.js';
import { retryDelay, shouldRetry } from './retry.js';

let cache: ResourceCache;
beforeEach(() => {
  vi.useFakeTimers();
  cache = createResourceCache();
  setResourceCacheScope(() => cache);
});
afterEach(() => {
  setResourceCacheScope(null);
  vi.useRealTimers();
});

function mount(fetcher: (info: FetchInfo) => Promise<string>, options: QueryOptions = {}) {
  let handle!: ReturnType<typeof query<string>>;
  const dispose = createRoot((d) => {
    handle = query(fetcher, { name: 'deals', ...options });
    return d;
  });
  return { handle, dispose };
}

const failing = (status?: number) => Object.assign(new Error('failed'), status === undefined ? {} : { status });

describe('retrying a failed fetch', () => {
  it('tries twice more by default, after 1 s then 2 s, and shows the value that comes', async () => {
    let calls = 0;
    const { handle, dispose } = mount(async () => {
      calls++;
      if (calls < 3) throw failing(503);
      return 'v';
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toBe(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(calls).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toBe(2);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(calls).toBe(3);
    expect(handle()).toBe('v');
    dispose();
  });

  it('gives up after the last try and shows the error', async () => {
    const fetcher = vi.fn(async () => {
      throw failing(500);
    });
    const { handle, dispose } = mount(fetcher, { retry: 1 });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(handle.error).toBeInstanceOf(Error);
    dispose();
  });

  it('never retries a 4xx answer, unless a function says so', async () => {
    const refused = vi.fn(async () => {
      throw failing(404);
    });
    const { dispose } = mount(refused);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(refused).toHaveBeenCalledTimes(1);
    dispose();
    expect(shouldRetry((count) => count < 2, 1, failing(404))).toBe(true);
    expect(shouldRetry(2, 1, new Error('no status'))).toBe(true);
    expect([1, 2, 3, 6, 9].map(retryDelay)).toEqual([1_000, 2_000, 4_000, 30_000, 30_000]);
  });
});

describe('stopping a request', () => {
  it('aborts the request of a dropped entry, and fetches again', async () => {
    const signals: AbortSignal[] = [];
    const { dispose } = mount(({ signal }) => {
      signals.push(signal);
      return new Promise<string>(() => {});
    });
    await vi.advanceTimersByTimeAsync(0);
    clearQueries('deals');
    await vi.advanceTimersByTimeAsync(0);
    expect(signals[0]!.aborted).toBe(true);
    expect(signals).toHaveLength(2);
    expect(signals[1]!.aborted).toBe(false);
    dispose();
  });

  it('aborts once the last reader leaves, and not while one remains or an effect runs again', async () => {
    const signals: AbortSignal[] = [];
    const fetcher = ({ signal }: FetchInfo) => {
      signals.push(signal);
      return new Promise<string>(() => {});
    };
    const first = mount(fetcher);
    const second = mount(fetcher);
    await vi.advanceTimersByTimeAsync(0);
    first.handle.refetch();
    first.dispose();
    await vi.advanceTimersByTimeAsync(0);
    expect(signals).toHaveLength(1);
    expect(signals[0]!.aborted).toBe(false);
    second.dispose();
    await vi.advanceTimersByTimeAsync(0);
    expect(signals[0]!.aborted).toBe(true);
  });

  it('stops retrying once aborted', async () => {
    const fetcher = vi.fn(async () => {
      throw failing(503);
    });
    const { dispose } = mount(fetcher);
    await vi.advanceTimersByTimeAsync(0);
    dispose();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

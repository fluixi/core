// @vitest-environment jsdom
/**
 * Back to the tab or back online, a mounted query fetches again when its value is past its ttl
 * or its last fetch failed; a fresh value is left alone, and readers of one key share the request.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from './graph/runtime.js';
import { createResourceCache, setResourceCacheScope } from './graph/ssr-hooks.js';
import { query, type QueryOptions } from './query.js';

beforeEach(() => {
  vi.useFakeTimers();
  const cache = createResourceCache();
  setResourceCacheScope(() => cache);
});
afterEach(() => {
  setResourceCacheScope(null);
  vi.useRealTimers();
});

const focus = () => document.dispatchEvent(new Event('visibilitychange'));
const online = () => window.dispatchEvent(new Event('online'));
const settle = () => vi.advanceTimersByTimeAsync(0);

function mount(fetcher: () => Promise<string>, options: QueryOptions = {}) {
  let handle!: ReturnType<typeof query<string>>;
  const dispose = createRoot((d) => {
    handle = query(fetcher, { name: 'deals', ...options });
    return d;
  });
  return { handle, dispose };
}

describe('refreshing on focus and reconnect', () => {
  it('fetches a value past its ttl again when the tab comes back, and leaves a fresh one', async () => {
    const fetcher = vi.fn(async () => 'v');
    const { dispose } = mount(fetcher, { ttl: 30_000 });
    await settle();
    focus();
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(31_000);
    focus();
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(2);
    dispose();
  });

  it('fetches again when the network comes back after a failure', async () => {
    let fail = true;
    const fetcher = vi.fn(async () => {
      if (fail) throw new Error('offline');
      return 'v';
    });
    const { handle, dispose } = mount(fetcher, { retry: 0 });
    await settle();
    expect(handle.error).toBeInstanceOf(Error);
    fail = false;
    online();
    await settle();
    expect(handle()).toBe('v');
    dispose();
  });

  it('shares one request between readers of a key, and stops when unmounted', async () => {
    const fetcher = vi.fn(async () => 'v');
    const first = mount(fetcher, { ttl: 1_000 });
    const second = mount(fetcher, { ttl: 1_000 });
    await settle();
    await vi.advanceTimersByTimeAsync(2_000);
    focus();
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(2);
    first.dispose();
    second.dispose();
    await vi.advanceTimersByTimeAsync(2_000);
    focus();
    online();
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('fetches again when the window takes the focus while already visible', async () => {
    const fetcher = vi.fn(async () => 'v');
    const { dispose } = mount(fetcher, { ttl: 1_000 });
    await settle();
    await vi.advanceTimersByTimeAsync(2_000);
    window.dispatchEvent(new Event('focus'));
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(2);
    dispose();
  });

  it('does nothing with refreshOn: []', async () => {
    const fetcher = vi.fn(async () => 'v');
    const { dispose } = mount(fetcher, { ttl: 1_000, refreshOn: [] });
    await settle();
    await vi.advanceTimersByTimeAsync(2_000);
    focus();
    online();
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(1);
    dispose();
  });
});

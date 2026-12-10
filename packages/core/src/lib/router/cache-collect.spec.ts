// @vitest-environment node
/** `cache()` entries nobody reads are removed after `gcTime`, never before their `ttl`, as queries are. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createResourceCache } from '@fluixi/reactive/signal';
import { cache } from './data.js';

const MINUTE = 60_000;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('cache() collection', () => {
  it('removes an entry unread for gcTime and keeps one read within it', async () => {
    const store = createResourceCache();
    const orgs = cache(async (id: string) => `org ${id}`, 'orgs', { cache: store });
    await orgs('a');
    await orgs('b');
    await vi.advanceTimersByTimeAsync(4 * MINUTE);
    await orgs('b');
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    expect([...store.keys()]).toEqual(['orgs:["b"]']);
  });

  it('keeps an entry until its ttl when that is longer', async () => {
    const store = createResourceCache();
    const stages = cache(async () => 'stages', 'stages', { cache: store, ttl: 10 * MINUTE });
    await stages();
    await vi.advanceTimersByTimeAsync(7 * MINUTE);
    expect([...store.keys()]).toHaveLength(1);
  });
});

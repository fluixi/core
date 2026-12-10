// @vitest-environment node
/**
 * A list read a page at a time kept as one entry: `loadMore` adds the next page for every reader,
 * `hasMore` follows the last cursor, and a dropped list comes back with as many pages, each from
 * the cursor the page before it returned.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from './graph/runtime.js';
import { createResourceCache, setResourceCacheScope, type ResourceCache } from './graph/ssr-hooks.js';
import { clearQueries, queryPages } from './query.js';
import { signal } from './api.js';

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
let cache: ResourceCache;
beforeEach(() => {
  cache = createResourceCache();
  setResourceCacheScope(() => cache);
});
afterEach(() => setResourceCacheScope(null));

interface Page {
  items: string[];
  next: number | null;
}
/** Rows a0..a4 for search "a", two per page; the cursor is the index of the next row. */
let rows: Record<string, string[]> = {};
const calls: (number | undefined)[] = [];
let failNext = 0;
const signals: AbortSignal[] = [];
const fetchPage = async (text: string, cursor: number | undefined, info: { signal: AbortSignal }): Promise<Page> => {
  calls.push(cursor);
  signals.push(info.signal);
  if (failNext > 0) {
    failNext--;
    throw Object.assign(new Error('busy'), { status: 503 });
  }
  const all = rows[text] ?? [];
  const from = cursor ?? 0;
  return { items: all.slice(from, from + 2), next: from + 2 < all.length ? from + 2 : null };
};

function mount(text: () => string, retry = 0) {
  let handle!: ReturnType<typeof queryPages<Page, number, string>>;
  const dispose = createRoot((d) => {
    handle = queryPages(text, fetchPage, { name: 'customers', retry, next: (page) => page.next });
    return d;
  });
  return { handle, dispose };
}
const items = (handle: { latest: { pages: Page[] } | undefined }) => handle.latest?.pages.flatMap((page) => page.items);

describe('queryPages', () => {
  beforeEach(() => {
    rows = { a: ['a0', 'a1', 'a2', 'a3', 'a4'], b: ['b0'] };
    calls.length = 0;
    signals.length = 0;
    failNext = 0;
  });

  it('starts again from one page when its key comes back after its entry was removed', async () => {
    const text = signal('a');
    const list = mount(() => text());
    await settled();
    await list.handle.loadMore();
    text.set('b');
    await settled();
    clearQueries('customers');
    await settled();
    calls.length = 0;
    text.set('a');
    await settled();
    expect(calls).toEqual([undefined]);
    expect(items(list.handle)).toEqual(['a0', 'a1']);
    list.dispose();
  });

  it('tries loadMore again after a failure, as retry allows', async () => {
    vi.useFakeTimers();
    try {
      const list = mount(() => 'a', 1);
      await vi.advanceTimersByTimeAsync(0);
      failNext = 1;
      const more = list.handle.loadMore();
      await vi.advanceTimersByTimeAsync(1_000);
      await more;
      expect(calls).toEqual([undefined, 2, 2]);
      expect(items(list.handle)).toEqual(['a0', 'a1', 'a2', 'a3']);
      list.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops loadMore when the key changes, without an error', async () => {
    const text = signal('a');
    const list = mount(() => text());
    await settled();
    const more = list.handle.loadMore();
    text.set('b');
    await expect(more).resolves.toBeUndefined();
    expect(signals[1]!.aborted).toBe(true);
    list.dispose();
  });

  it('loads more until the last page, for every reader', async () => {
    const one = mount(() => 'a');
    const two = mount(() => 'a');
    await settled();
    expect(items(one.handle)).toEqual(['a0', 'a1']);
    expect(one.handle.hasMore()).toBe(true);
    await one.handle.loadMore();
    await one.handle.loadMore();
    expect(items(two.handle)).toEqual(['a0', 'a1', 'a2', 'a3', 'a4']);
    expect(one.handle.hasMore()).toBe(false);
    await one.handle.loadMore();
    expect(calls).toEqual([undefined, 2, 4]);
    one.dispose();
    two.dispose();
  });

  it('fetches the loaded pages again in order when the list is dropped', async () => {
    const list = mount(() => 'a');
    await settled();
    await list.handle.loadMore();
    rows.a = ['new', ...rows.a!];
    calls.length = 0;
    clearQueries('customers');
    await settled();
    expect(calls).toEqual([undefined, 2]);
    expect(items(list.handle)).toEqual(['new', 'a0', 'a1', 'a2']);
    list.dispose();
  });

  it('refreshes the loaded pages in one request with fetchPages, and loadMore goes on from its cursor', async () => {
    const batches: number[] = [];
    let list!: ReturnType<typeof queryPages<Page, number, string>>;
    const dispose = createRoot((d) => {
      list = queryPages(() => 'a', fetchPage, {
        name: 'customers',
        retry: 0,
        next: (page) => page.next,
        fetchPages: async (text, count) => {
          batches.push(count);
          const all = rows[text] ?? [];
          const pages: Page[] = [];
          for (let from = 0; pages.length < count && from < all.length; from += 2) {
            pages.push({ items: all.slice(from, from + 2), next: from + 2 < all.length ? from + 2 : null });
          }
          return pages;
        },
      });
      return d;
    });
    await settled();
    await list.loadMore();
    calls.length = 0;
    clearQueries('customers');
    await settled();
    expect(batches).toEqual([2]);
    expect(calls).toEqual([]);
    expect(items(list)).toEqual(['a0', 'a1', 'a2', 'a3']);
    await list.loadMore();
    expect(calls).toEqual([4]);
    expect(items(list)).toEqual(['a0', 'a1', 'a2', 'a3', 'a4']);
    dispose();
  });

  it('stops at a list shorter than before', async () => {
    const list = mount(() => 'a');
    await settled();
    await list.handle.loadMore();
    rows.a = ['a0'];
    clearQueries('customers');
    await settled();
    expect(items(list.handle)).toEqual(['a0']);
    expect(list.handle.hasMore()).toBe(false);
    list.dispose();
  });

  it('drops a page that arrives after the list moved to another key', async () => {
    let text = 'a';
    const list = mount(() => text);
    await settled();
    const more = list.handle.loadMore();
    text = 'b';
    await more;
    expect(cache.get('customers:"a"')?.value).toEqual({ pages: [{ items: ['a0', 'a1'], next: 2 }] });
    list.dispose();
  });
});

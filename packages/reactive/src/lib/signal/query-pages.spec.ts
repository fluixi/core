// @vitest-environment node
/**
 * A list read a page at a time kept as one entry: `loadMore` adds the next page for every reader,
 * `hasMore` follows the last cursor, and a dropped list comes back with as many pages, each from
 * the cursor the page before it returned.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRoot } from './graph/runtime.js';
import { createResourceCache, setResourceCacheScope, type ResourceCache } from './graph/ssr-hooks.js';
import { clearQueries, queryPages } from './query.js';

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
const fetchPage = async (text: string, cursor: number | undefined): Promise<Page> => {
  calls.push(cursor);
  const all = rows[text] ?? [];
  const from = cursor ?? 0;
  return { items: all.slice(from, from + 2), next: from + 2 < all.length ? from + 2 : null };
};

function mount(text: () => string) {
  let handle!: ReturnType<typeof queryPages<Page, number, string>>;
  const dispose = createRoot((d) => {
    handle = queryPages(text, fetchPage, { name: 'customers', retry: 0, next: (page) => page.next });
    return d;
  });
  return { handle, dispose };
}
const items = (handle: { latest: { pages: Page[] } | undefined }) => handle.latest?.pages.flatMap((page) => page.items);

describe('queryPages', () => {
  beforeEach(() => {
    rows = { a: ['a0', 'a1', 'a2', 'a3', 'a4'], b: ['b0'] };
    calls.length = 0;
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

// @vitest-environment node
/**
 * A write shown before the server confirms it: `update` and `updateQueries` change the entry for
 * every query reading it, and `undo()` puts the old value back unless a fetch landed since.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRoot } from './graph/runtime.js';
import { createResourceCache, setResourceCacheScope, type ResourceCache } from './graph/ssr-hooks.js';
import { query, updateQueries } from './query.js';

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
let cache: ResourceCache;
beforeEach(() => {
  cache = createResourceCache();
  setResourceCacheScope(() => cache);
});
afterEach(() => setResourceCacheScope(null));

function mount<T>(make: () => ReturnType<typeof query<T>>) {
  let handle!: ReturnType<typeof query<T>>;
  const dispose = createRoot((d) => {
    handle = make();
    return d;
  });
  return { handle, dispose };
}

describe('update', () => {
  it('shows the written value in every query reading the entry, and undo puts it back', async () => {
    let server = ['a', 'b'];
    const fetch = async () => [...server];
    const one = mount(() => query(fetch, { name: 'stages', retry: 0 }));
    const two = mount(() => query(fetch, { name: 'stages', retry: 0 }));
    await settled();
    const undo = one.handle.update((list) => [...(list ?? []), 'c']);
    expect(one.handle()).toEqual(['a', 'b', 'c']);
    expect(two.handle()).toEqual(['a', 'b', 'c']);
    undo();
    expect(two.handle()).toEqual(['a', 'b']);
    one.dispose();
    two.dispose();
  });

  it('lets a fetch that landed after the write win over undo', async () => {
    let server = 'old';
    const one = mount(() => query(async () => server, { name: 'deal', retry: 0 }));
    await settled();
    const undo = one.handle.update(() => 'mine');
    server = 'confirmed';
    one.handle.refetch();
    await settled();
    undo();
    expect(one.handle()).toBe('confirmed');
    one.dispose();
  });
});

describe('updateQueries', () => {
  it('writes every entry of a name, leaves unchanged ones alone, and undoes them all', async () => {
    const lists: Record<string, string[]> = { open: ['d1', 'd2'], won: ['d3'] };
    const open = mount(() => query(() => 'open', async (key) => lists[key]!, { name: 'deals', retry: 0 }));
    const won = mount(() => query(() => 'won', async (key) => lists[key]!, { name: 'deals', retry: 0 }));
    await settled();
    const touched: string[] = [];
    const undo = updateQueries<string[]>('deals', (list, key) => {
      touched.push(key);
      return list.includes('d1') ? list.filter((id) => id !== 'd1') : list;
    });
    expect(touched.sort()).toEqual(['deals:"open"', 'deals:"won"']);
    expect(open.handle()).toEqual(['d2']);
    expect(won.handle()).toEqual(['d3']);
    undo();
    expect(open.handle()).toEqual(['d1', 'd2']);
    open.dispose();
    won.dispose();
  });
});

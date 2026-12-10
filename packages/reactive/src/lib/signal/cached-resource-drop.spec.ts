// @vitest-environment node
/**
 * A mounted cached resource whose entry is dropped elsewhere (a `revalidate` after a write, a
 * `clearCachedResources`, another handle's `invalidate`) fetches again and shows the new value,
 * keeping its current one on screen meanwhile. Before, it heard nothing: it served the old value
 * until its own key changed, so a page never showed what a write had changed.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { createEffect } from './graph/compat.js';
import { createRoot } from './graph/runtime.js';
import { createResourceCache, setResourceCacheScope, type ResourceCache } from './graph/ssr-hooks.js';
import { cachedResource, clearCachedResources } from './cached-resource.js';

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function mount(name: string, fetcher: () => Promise<string>) {
  let handle!: ReturnType<typeof cachedResource<string>>;
  const seen: (string | undefined)[] = [];
  const dispose = createRoot((d) => {
    handle = cachedResource(fetcher, { name });
    createEffect(() => void seen.push(handle.latest));
    return d;
  });
  return { handle, seen, dispose };
}

let cache: ResourceCache;
afterEach(() => setResourceCacheScope(null));

describe('a dropped entry', () => {
  it('is fetched again by the handles showing it, the old value visible meanwhile', async () => {
    cache = createResourceCache();
    setResourceCacheScope(() => cache);
    let calls = 0;
    const a = mount('deals', async () => `deals-${++calls}`);
    const b = mount('deals', async () => `deals-${++calls}`);
    await settled();
    expect([a.handle.latest, b.handle.latest, calls]).toEqual(['deals-1', 'deals-1', 1]);

    clearCachedResources('deals');
    expect(a.handle.latest).toBe('deals-1');
    await settled();
    expect([a.handle.latest, b.handle.latest]).toEqual(['deals-2', 'deals-2']);
    expect(calls).toBe(2); // both handles joined one request
    expect(a.seen.slice(a.seen.indexOf('deals-1'))).not.toContain(undefined); // never blank after the first value
    a.dispose();
    b.dispose();
  });

  it('reaches the other handles when one invalidates, and fetches once', async () => {
    cache = createResourceCache();
    setResourceCacheScope(() => cache);
    let calls = 0;
    const a = mount('stages', async () => `s${++calls}`);
    const b = mount('stages', async () => `s${++calls}`);
    await settled();
    a.handle.invalidate();
    await settled();
    expect([a.handle.latest, b.handle.latest, calls]).toEqual(['s2', 's2', 2]);
    a.dispose();
    b.dispose();
  });

  it('leaves other names alone, and stops listening once disposed', async () => {
    cache = createResourceCache();
    setResourceCacheScope(() => cache);
    let deals = 0;
    let stages = 0;
    const d = mount('deals', async () => `d${++deals}`);
    const s = mount('stages', async () => `s${++stages}`);
    await settled();
    clearCachedResources('deals');
    await settled();
    expect([deals, stages]).toEqual([2, 1]);
    d.dispose();
    clearCachedResources('deals');
    await settled();
    expect(deals).toBe(2);
    s.dispose();
  });

  it('is fetched again after the whole cache is cleared', async () => {
    cache = createResourceCache();
    setResourceCacheScope(() => cache);
    let calls = 0;
    const a = mount('me', async () => `me${++calls}`);
    await settled();
    clearCachedResources();
    await settled();
    expect(a.handle.latest).toBe('me2');
    a.dispose();
  });
});

describe('a drop while the entry is being fetched', () => {
  it('asks again, and the earlier answer neither shows nor stays in the cache', async () => {
    cache = createResourceCache();
    setResourceCacheScope(() => cache);
    const answers: ((value: string) => void)[] = [];
    const a = mount('stages', () => new Promise<string>((resolve) => answers.push(resolve)));
    await settled();
    answers[0]('stages-1');
    await settled();
    expect(a.handle.latest).toBe('stages-1');

    clearCachedResources('stages');
    await settled();
    expect(answers).toHaveLength(2);
    // A second change lands while the refetch it caused is still running.
    clearCachedResources('stages');
    await settled();
    expect(answers).toHaveLength(3);

    answers[2]('stages-3');
    await settled();
    answers[1]('stages-2');
    await settled();
    expect(a.handle.latest).toBe('stages-3');
    expect([...cache.keys()].map((key) => cache.get(key)?.value)).toEqual(['stages-3']);
    a.dispose();
  });
});

// @vitest-environment node
/**
 * `updateQueries` on `cache()` entries reloads the routes on screen once, and they read the
 * written value; a write to a query's own entries reloads nothing.
 */
import { describe, expect, it } from 'vitest';
import { createResourceCache } from '@fluixi/reactive/signal';
import { updateQueries } from '@fluixi/reactive/query';
import { cache, onRevalidate } from './data.js';

const tick = () => new Promise<void>((resolve) => queueMicrotask(resolve));

describe('writing cache() entries', () => {
  it('reloads the mounted routes once, and they read the written value', async () => {
    const store = createResourceCache();
    const deals = cache(async (stage: string) => [`${stage}-1`, `${stage}-2`], 'route-deals', { cache: store });
    await deals('open');
    await deals('won');
    let reloads = 0;
    const stop = onRevalidate(() => reloads++);
    const undo = updateQueries<string[]>('route-deals', (list) => list.slice(1), store);
    await tick();
    expect(reloads).toBe(1);
    expect(await deals('open')).toEqual(['open-2']);
    undo();
    await tick();
    expect(reloads).toBe(2);
    expect(await deals('open')).toEqual(['open-1', 'open-2']);
    stop();
  });

  it('leaves the routes alone for a name made by query, not cache()', async () => {
    const store = createResourceCache();
    const other = cache(async () => 1, 'route-other', { cache: store });
    await other();
    store.set('only-query:true', { value: 1, timestamp: Date.now() });
    let reloads = 0;
    const stop = onRevalidate(() => reloads++);
    updateQueries<number>('only-query', (n) => n + 1, store);
    await tick();
    expect(reloads).toBe(0);
    stop();
  });
});

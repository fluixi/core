// @vitest-environment jsdom
/** How often a page's data loads, and how often what reads it runs, when several things change at once. */
import { describe, it, expect, beforeEach } from 'vitest';
import { createComponent, createNativeElement, render } from '@fluixi/dom';
import { createEffect, createMemo, createRoot, createSignal } from '@fluixi/reactive/signal';
import { ensureIntegration } from '../render/component.js';
import { Router, action, cache, createMemoryHistory, revalidate, useRouteData } from './index.js';

beforeEach(() => ensureIntegration());

const tick = () => new Promise((r) => setTimeout(r, 0));

/** A page at `/` whose effect notes every value it reads from its route data. */
async function page(load: (args: any, owner: unknown, cancelled: () => boolean, track: (deps: () => unknown) => void) => unknown) {
  const reads: unknown[] = [];
  let loads = 0;
  const Page = () => {
    const data = useRouteData();
    createEffect(() => void reads.push(data()));
    return createNativeElement('p');
  };
  const data = (...args: Parameters<typeof load>) => (loads++, load(...args));
  createRoot(() => {
    const view = createMemo(() =>
      createComponent(Router, { routes: [{ path: '/', component: Page, data }], history: createMemoryHistory('/') } as never),
    );
    render(view, document.createElement('div'));
  });
  await tick();
  return { reads, loads: () => loads };
}

describe('route data read by a page', () => {
  it('loads and runs its readers once when an action invalidates several names', async () => {
    let n = 0;
    const editor = cache(async () => ({ n: ++n }), 'reads-editor');
    const { reads, loads } = await page(() => editor());
    expect([reads.length, loads()]).toEqual([1, 1]);

    const save = action(async () => {}, 'reads.save', { invalidates: ['reads-list', 'reads-editor', 'reads-tags', 'reads-stock'] });
    await save();
    await tick();
    expect(n).toBe(2);
    expect(reads).toEqual([{ n: 1 }, { n: 2 }]);
    expect(loads()).toBe(2);
  });

  it('loads once for several revalidate calls in a row', async () => {
    let n = 0;
    const editor = cache(async () => ({ n: ++n }), 'reads-calls');
    const { reads, loads } = await page(() => editor());
    revalidate('reads-other');
    revalidate('reads-calls');
    revalidate('reads-another');
    await tick();
    expect(reads).toEqual([{ n: 1 }, { n: 2 }]);
    expect(loads()).toBe(2);
  });

  it('does not run its readers when the reload brings the same value', async () => {
    const editor = cache(async () => ({ n: 1 }), 'reads-same');
    const { reads } = await page(() => editor());
    revalidate('reads-unrelated');
    await tick();
    expect(reads).toHaveLength(1);
  });

  it('loads again for routeDeps only when a value they return changes', async () => {
    const [user, setUser] = createSignal({ id: 'ann' });
    const { reads, loads } = await page((_args, _owner, _cancelled, track) => {
      track(() => [user().id, 'org']);
      return Promise.resolve(user().id);
    });
    setUser({ id: 'ann' });
    await tick();
    expect(loads()).toBe(1);
    setUser({ id: 'bob' });
    await tick();
    expect(loads()).toBe(2);
    expect(reads).toEqual(['ann', 'bob']);
  });
});

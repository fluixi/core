// @vitest-environment jsdom
/**
 * `revalidate(name)` after a write reaches the cached resources a page shows, not only route
 * data: each fetches again and shows the new value. Before, a resource mounted in a component
 * or a custom element kept its old value until its own key changed.
 */
import { describe, expect, it } from 'vitest';
import { createEffect, createRoot } from '@fluixi/reactive/signal';
import { cachedResource } from '@fluixi/reactive/cached-resource';
import { revalidate } from './data.js';

describe('revalidate', () => {
  it('refreshes a mounted cached resource of that name, and only that name', async () => {
    let deals = 0;
    let stages = 0;
    let dealsHandle!: ReturnType<typeof cachedResource<string>>;
    let stagesHandle!: ReturnType<typeof cachedResource<string>>;
    const dispose = createRoot((d) => {
      dealsHandle = cachedResource(async () => `deals-${++deals}`, { name: 'spec-deals' });
      stagesHandle = cachedResource(async () => `stages-${++stages}`, { name: 'spec-stages' });
      createEffect(() => void [dealsHandle.latest, stagesHandle.latest]);
      return d;
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    revalidate('spec-deals');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect([dealsHandle.latest, stagesHandle.latest]).toEqual(['deals-2', 'stages-1']);
    dispose();
  });
});

// @vitest-environment jsdom
/**
 * `revalidate(name)` after a write reaches the cached resources a page shows, not only route
 * data: each fetches again and shows the new value. Before, a resource mounted in a component
 * or a custom element kept its old value until its own key changed.
 */
import { describe, expect, it } from 'vitest';
import { createEffect, createRoot } from '@fluixi/reactive/signal';
import { query } from '@fluixi/reactive/query';
import { revalidate } from './data.js';

describe('revalidate', () => {
  it('refreshes a mounted cached resource of that name, and only that name', async () => {
    let deals = 0;
    let stages = 0;
    let dealsHandle!: ReturnType<typeof query<string>>;
    let stagesHandle!: ReturnType<typeof query<string>>;
    const dispose = createRoot((d) => {
      dealsHandle = query(async () => `deals-${++deals}`, { name: 'spec-deals' });
      stagesHandle = query(async () => `stages-${++stages}`, { name: 'spec-stages' });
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

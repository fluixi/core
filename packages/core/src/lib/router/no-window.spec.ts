// @vitest-environment jsdom
/** The router and transferred state on a page whose `window` is missing or has no events. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setServerMode } from '@fluixi/dom';

afterEach(() => {
  setServerMode(false);
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('a page without a browser window', () => {
  it('loads when window has no addEventListener', async () => {
    vi.resetModules();
    vi.stubGlobal('window', {});
    await expect(import('./data.js')).resolves.toBeDefined();
    await expect(import('../server/hydration.js')).resolves.toBeDefined();
  });

  it('reports a missing router instead of handing out the server stub', async () => {
    const { useRouter } = await import('./index.js');
    vi.stubGlobal('window', undefined);
    expect(() => useRouter()).toThrow('within <Router>');
  });

  it('runs the client resolver of isomorphic state', async () => {
    const { createIsomorphicState } = await import('../isomorphic.js');
    vi.stubGlobal('window', undefined);
    const state = createIsomorphicState('no-window', { server: () => 'server', client: () => 'client' });
    expect(state.value()).toBe('client');
  });

  it('does not store hydration data', async () => {
    const { useHydrationData } = await import('../server/hydration.js');
    vi.stubGlobal('window', undefined);
    expect(useHydrationData('no-window', 1)).toBe(1);
    expect(useHydrationData('no-window', 2)).toBe(2);
  });
});

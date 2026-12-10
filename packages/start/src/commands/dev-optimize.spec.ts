import { describe, expect, it } from 'vitest';
import { devOptimizeDeps } from './dev.js';

const cfg = { root: '/app', clientEntry: 'src/entry-client.tsx', routesDir: 'src/routes' };

describe('devOptimizeDeps', () => {
  it('scans the client entry and every route file up front, not the specs', () => {
    expect(devOptimizeDeps(cfg, () => false).entries).toEqual(['src/entry-client.tsx', 'src/routes/**/*.{ts,tsx,js,jsx}', '!src/routes/**/*.{spec,test}.*']);
  });

  it('pre-bundles the hydration import only when Vite pre-bundles the package anyway (installed, not linked)', () => {
    expect(devOptimizeDeps(cfg, (id) => id === '@fluixi/web-components/hydrate').include).toEqual(['@fluixi/web-components/hydrate']);
    expect(devOptimizeDeps(cfg, () => false).include).toEqual([]);
  });
});

import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { devOptimizeDeps } from './dev.js';

const cfg = { root: '/app', clientEntry: 'src/entry-client.tsx', routesDir: 'src/routes' };

describe('devOptimizeDeps', () => {
  it('scans the client entry and every route file up front, not the specs', () => {
    expect(devOptimizeDeps(cfg, () => false).entries).toEqual(['src/entry-client.tsx', 'src/routes/**/*.{ts,tsx,js,jsx}', '!src/routes/**/*.{spec,test}.*']);
  });

  it('scans the entry file that exists, and index.html when there is one', () => {
    const root = mkdtempSync(join(tmpdir(), 'fluixi-entries-'));
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src', 'entry-client.tsx'), '');
    writeFileSync(join(root, 'index.html'), '');
    // Configured without the extension the file has: the scan missed the entry and Vite found
    // the framework's own imports on the first page, then reloaded it.
    const { entries } = devOptimizeDeps({ root, clientEntry: 'src/entry-client.ts', routesDir: 'src/routes' }, () => false);
    expect(entries.slice(0, 2)).toEqual(['src/entry-client.tsx', 'index.html']);
  });

  it('pre-bundles the imports the framework injects, only when Vite pre-bundles them anyway (installed, not linked)', () => {
    const all = devOptimizeDeps(cfg, () => true).include;
    // Found late on the first page of an installed app, each round of these reloaded it.
    expect(all).toEqual(expect.arrayContaining(['@fluixi/dom', '@fluixi/dom/hot', '@fluixi/reactive/signal', '@fluixi/core/router', '@fluixi/start/server-fn', '@fluixi/web-components/hydrate']));
    // From start, only the browser runtime a server function's stub calls: the rest is server code.
    expect(all.filter((id) => id.startsWith('@fluixi/start'))).toEqual(['@fluixi/start/server-fn']);
    expect(devOptimizeDeps(cfg, (id) => id === '@fluixi/web-components/hydrate').include).toEqual(['@fluixi/web-components/hydrate']);
    expect(devOptimizeDeps(cfg, () => false).include).toEqual([]);
  });
});

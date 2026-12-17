/**
 * A lazy component rendered on the server names its module in the page, so the host can link
 * that chunk's stylesheets: the module is tagged by the server build (here by hand, as the build
 * would), and the render's HTML starts with the list.
 */
import { describe, expect, it } from 'vitest';
import { createComponent } from '@fluixi/dom';
import { extractModulesMarker } from '@fluixi/dom/server';
// From @fluixi/server: it keeps the request across the awaits of a lazy load, as a server does.
import { renderToStringAsync } from '@fluixi/server';
import { lazy } from './lazy.js';
import { MODULE_IDS_KEY } from './module-ids.js';

const tag = (mod: object, id: string) => {
  ((globalThis as Record<symbol, unknown>)[MODULE_IDS_KEY] as WeakMap<object, string>).set(mod, id);
  return mod;
};

describe('lazy components on the server', () => {
  it('names the module that rendered, once, at the start of the HTML', async () => {
    const Chart = () => 'chart';
    const module = tag({ default: Chart }, 'src/chart/chart.tsx');
    const LazyChart = lazy(() => Promise.resolve(module as { default: typeof Chart }));
    const html = await renderToStringAsync(() => [createComponent(LazyChart, {}), createComponent(LazyChart, {})], { hydrationKeys: false });
    const { modules, body } = extractModulesMarker(html);
    expect(html.startsWith('<!--fx-m:')).toBe(true);
    expect(modules).toEqual(['src/chart/chart.tsx']);
    expect(body).toContain('chart');
    expect(body).not.toContain('fx-m:');
  });

  it('names nothing for a module the build did not tag, and leaves the HTML as it was', async () => {
    const Plain = () => 'plain';
    const LazyPlain = lazy(() => Promise.resolve({ default: Plain }));
    const html = await renderToStringAsync(() => createComponent(LazyPlain, {}), { hydrationKeys: false });
    expect(html).not.toContain('fx-m:');
    expect(extractModulesMarker(html)).toEqual({ modules: [], body: html });
  });

  it('reads a marker that does not parse as none, and keeps the page', () => {
    expect(extractModulesMarker('<!--fx-m:%7Bbroken-->x')).toEqual({ modules: [], body: 'x' });
  });
});

describe('lazy components a server page rendered, in the browser', () => {
  it('load by the id their loader carries, nested ones included, unknown ids ignored', async () => {
    const { LOADER_ID_KEY, preloadRenderedModules } = await import('./module-ids.js');
    const { lazy } = await import('./lazy.js');
    const named = <T,>(id: string, loader: () => Promise<T>) => Object.assign(loader, { [LOADER_ID_KEY]: id });
    let innerLoaded = false;
    const Inner = () => 'inner';
    const Outer = () => 'outer';
    lazy(
      named('src/outer.tsx', async () => {
        // A module that defines a lazy component of its own registers it as it loads.
        lazy(named('src/inner.tsx', async () => ((innerLoaded = true), { default: Inner })));
        return { default: Outer };
      }),
    );
    await preloadRenderedModules(['src/outer.tsx', 'src/inner.tsx', 'src/unknown.tsx']);
    expect(innerLoaded).toBe(true);
  });
});


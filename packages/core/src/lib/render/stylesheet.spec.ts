/**
 * `<Stylesheet>` on the server: the content renders once the stylesheet's module has loaded, the
 * module is named for the host, and no fallback is built meanwhile.
 */
import { describe, expect, it } from 'vitest';
import { createComponent } from '@fluixi/dom';
import { extractModulesMarker } from '@fluixi/dom/server';
// From @fluixi/server: it keeps the request across the awaits, as a server does.
import { renderToStringAsync } from '@fluixi/server';
import { MODULE_IDS_KEY } from './module-ids.js';
import { Stylesheet } from './stylesheet.js';

const tagged = (id: string) => {
  const mod = {};
  ((globalThis as Record<symbol, unknown>)[MODULE_IDS_KEY] as WeakMap<object, string>).set(mod, id);
  return mod;
};

describe('<Stylesheet> on the server', () => {
  it('renders its content once the stylesheet loads, and names its module for the head', async () => {
    let fallbackBuilt = false;
    const html = await renderToStringAsync(
      () =>
        createComponent(Stylesheet, {
          load: () => new Promise((resolve) => setTimeout(() => resolve(tagged('src/chart.css')), 5)),
          get fallback() {
            fallbackBuilt = true;
            return 'loading';
          },
          children: 'chart',
        }),
      { hydrationKeys: false },
    );
    const { modules, body } = extractModulesMarker(html);
    expect(modules).toEqual(['src/chart.css']);
    expect(body).toBe('chart');
    expect(fallbackBuilt).toBe(false);
  });

  it('still renders its content when the stylesheet fails to load', async () => {
    const html = await renderToStringAsync(
      () => createComponent(Stylesheet, { load: () => Promise.reject(new Error('gone')), children: 'chart' }),
      { hydrationKeys: false },
    );
    expect(extractModulesMarker(html)).toEqual({ modules: [], body: 'chart' });
  });
});

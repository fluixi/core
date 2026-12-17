/**
 * A stylesheet loaded on demand in the page from its first paint: the server entry names it from
 * the request, and the handler links its built file in the head, rendered, streamed or a shell.
 */
import { describe, expect, it, vi } from 'vitest';
import { createHandlerFrom } from './handler-core.js';
import { moduleIdsVitePlugin, SET_STYLESHEET_URLS_EXPORT, stylesheetsVitePlugins } from './stylesheets.js';

const TEMPLATE = '<!doctype html><html><head><title>t</title></head><body><div id="root"><!--app-html--></div></body></html>';
const LIST = { '@ui/skin-glass/styles.css': ['/assets/glass-1.css'], '@ui/skin-paper/styles.css': ['/assets/paper-1.css'] };

// The reader's skin, from a cookie, as an app's hook would read it.
const stylesheets = (request: Request) => {
  const skin = /skin=(\w+)/.exec(request.headers.get('cookie') ?? '')?.[1];
  return skin ? [`@ui/skin-${skin}/styles.css`] : [];
};
const asGlass = new Request('http://app.test/page', { headers: { cookie: 'skin=glass' } });
const links = (html: string) => [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);

describe('stylesheets(request) of the server entry', () => {
  it('links the reader\'s stylesheet in a rendered page, and tells the app\'s core where all of them are', async () => {
    const share = vi.fn();
    const mod = { render: () => '<p>hi</p>', stylesheets, [SET_STYLESHEET_URLS_EXPORT]: share };
    const handler = createHandlerFrom({ template: TEMPLATE, mod, cfg: { ssr: true, mountId: 'root' }, stylesheets: LIST });
    const html = await (await handler(asGlass)).text();
    expect(links(html)).toEqual(['/assets/glass-1.css']);
    expect(html.indexOf('/assets/glass-1.css')).toBeLessThan(html.indexOf('</head>'));
    const urls = share.mock.calls[0]![0] as (specifier: string) => readonly string[];
    expect(urls('@ui/skin-paper/styles.css')).toEqual(['/assets/paper-1.css']);
    expect(urls('@ui/unknown.css')).toEqual([]);
  });

  it('links it in the head of a streamed page, which goes out before the body renders', async () => {
    const renderStream = () =>
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('<p>hi</p>'));
          controller.close();
        },
      });
    const mod = { renderStream, stylesheets };
    const handler = createHandlerFrom({ template: TEMPLATE, mod, cfg: { ssr: true, mountId: 'root' }, stylesheets: LIST });
    const html = await (await handler(asGlass)).text();
    expect(links(html)).toEqual(['/assets/glass-1.css']);
    expect(html.indexOf('/assets/glass-1.css')).toBeLessThan(html.indexOf('</head>'));
  });

  it('links it in the shell of a single-page app the server sends', async () => {
    const handler = createHandlerFrom({ template: TEMPLATE, mod: { stylesheets }, cfg: { ssr: false, mountId: 'root' }, stylesheets: LIST });
    expect(links(await (await handler(asGlass)).text())).toEqual(['/assets/glass-1.css']);
  });

  it('sends the page without them when the hook throws, a name is unknown, or the build lists none', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const page = async (mod: object, list: typeof LIST | null) =>
      (await createHandlerFrom({ template: TEMPLATE, mod: { render: () => '<p>hi</p>', ...mod }, cfg: { ssr: true, mountId: 'root' }, stylesheets: list })(asGlass)).text();

    const thrown = await page({ stylesheets: () => { throw new Error('no cookie parser'); } }, LIST);
    expect(thrown).toContain('<p>hi</p>');
    expect(links(thrown)).toEqual([]);
    expect(error).toHaveBeenCalled();
    expect(links(await page({ stylesheets: () => ['@ui/unknown.css'] }, LIST))).toEqual([]);
    expect(links(await page({ stylesheets }, null))).toEqual([]);
    error.mockRestore();
  });

  it('has the server entry re-export core\'s setter, and only the server entry', async () => {
    const plugins = (await stylesheetsVitePlugins({ root: '/app', serverEntry: 'src/entry-server.ts' })) as {
      name: string;
      transform?: (code: string, id: string, options?: { ssr?: boolean }) => { code: string } | null;
    }[];
    const entry = plugins.find((p) => p.name === 'fluixi-stylesheets-entry')!;
    expect(entry.transform!('export const a = 1;', '/app/src/entry-server.ts', { ssr: true })!.code).toContain(
      `export { setStylesheetUrls as ${SET_STYLESHEET_URLS_EXPORT} } from '@fluixi/core';`,
    );
    expect(entry.transform!('export const a = 1;', '/app/src/entry-server.ts', { ssr: false })).toBeNull();
    expect(entry.transform!('export const a = 1;', '/app/src/other.ts', { ssr: true })).toBeNull();
    expect(plugins.some((p) => p.name === 'fluixi:stylesheets')).toBe(true);
  });
});

describe('stylesheets of lazy components rendered on the server', () => {
  const MARKED = '<!--fx-m:' + encodeURIComponent(JSON.stringify(['src/chart/chart.tsx'])) + '--><p>chart</p>';
  const ASSETS = { 'src/chart/chart.tsx': ['/assets/chart-1.css'] };

  it('links the module\'s stylesheets in the head of a rendered page, and drops the list', async () => {
    const handler = createHandlerFrom({ template: TEMPLATE, mod: { render: () => MARKED }, cfg: { ssr: true, mountId: 'root' }, moduleAssets: ASSETS });
    const html = await (await handler(new Request('http://app.test/'))).text();
    expect(links(html)).toEqual(['/assets/chart-1.css']);
    expect(html.indexOf('/assets/chart-1.css')).toBeLessThan(html.indexOf('</head>'));
    expect(html).not.toContain('fx-m:');
    expect(html).toContain('<p>chart</p>');
  });

  it('links them in the head of a streamed page, which the render reaches before it goes out', async () => {
    const renderStream = () =>
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(MARKED));
          controller.close();
        },
      });
    const handler = createHandlerFrom({ template: TEMPLATE, mod: { renderStream }, cfg: { ssr: true, mountId: 'root' }, moduleAssets: ASSETS });
    const html = await (await handler(new Request('http://app.test/'))).text();
    expect(links(html)).toEqual(['/assets/chart-1.css']);
    expect(html.indexOf('/assets/chart-1.css')).toBeLessThan(html.indexOf('</head>'));
    expect(html).not.toContain('fx-m:');
  });

  it('tags what the app\'s own server code loads with import(), and leaves the rest alone', async () => {
    const plugin = moduleIdsVitePlugin({ root: '/app' }) as { transform: (this: unknown, code: string, id: string, options?: { ssr?: boolean }) => Promise<{ code: string } | null> };
    const context = {
      parse: (code: string) => ({ type: 'Program', body: [{ type: 'ExpressionStatement', expression: { type: 'ImportExpression', source: { type: 'Literal', value: './chart.js' }, start: code.indexOf('import('), end: code.indexOf(')') + 1 } }] }),
      resolve: async (source: string) => ({ id: '/app/src/' + source.replace('./', '').replace('.js', '.tsx') }),
    };
    const code = "const C = import('./chart.js');";
    const out = await plugin.transform.call(context, code, '/app/src/page.tsx', { ssr: true });
    expect(out!.code).toBe(
      "const C = import('./chart.js').then((m) => ((globalThis[Symbol.for('fluixi.moduleIds')] ??= new WeakMap()).set(m, \"src/chart.tsx\"), m));",
    );
    expect(await plugin.transform.call(context, code, '/app/node_modules/x/index.js', { ssr: false })).toBeNull();
    expect(await plugin.transform.call(context, code, '/app/node_modules/x/index.js', { ssr: true })).toBeNull();
  });

  it('names the module each loader loads in the browser build, for preloading before hydration', async () => {
    const plugin = moduleIdsVitePlugin({ root: '/app' }) as { transform: (this: unknown, code: string, id: string, options?: { ssr?: boolean }) => Promise<{ code: string } | null> };
    const code = "const C = lazy(() => import('./chart.js'));";
    const arrow = { type: 'ArrowFunctionExpression', start: code.indexOf('() =>'), end: code.indexOf("'))") + 2, body: { type: 'ImportExpression', source: { type: 'Literal', value: './chart.js' } } };
    const context = {
      parse: () => ({ type: 'Program', body: [{ type: 'ExpressionStatement', expression: { type: 'CallExpression', arguments: [arrow] } }] }),
      resolve: async (source: string) => ({ id: '/app/src/' + source.replace('./', '').replace('.js', '.tsx') }),
    };
    const out = await plugin.transform.call(context, code, '/app/src/page.tsx', { ssr: false });
    expect(out!.code).toBe(
      "const C = lazy(Object.assign(() => import('./chart.js'), { [Symbol.for('fluixi.moduleId')]: \"src/chart.tsx\" }));",
    );
  });
});

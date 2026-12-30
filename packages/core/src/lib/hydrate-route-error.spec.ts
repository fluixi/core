// @vitest-environment jsdom
/**
 * A page whose data fails: the server shows the router's error view inside the layouts around the
 * page, and the browser adopts those layouts, then shows the page if its data loads this time.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import * as babel from '@babel/core';
import { transformTemplates } from '@fluixi/compiler/transform';
import * as DOM from '@fluixi/dom';
import { resetServerDataCache } from '../../../dom/src/lib/dom/server/fx-data.js';
import * as S from '@fluixi/reactive/signal';
import * as Fluixi from '@fluixi/core';
import * as RouterNext from './router/index.js';
import { renderRequestAsync, renderToBodyStream, setServerMode } from '@fluixi/server';
import { ensureIntegration } from './render/component.js';
import { startClient } from './client/index.js';

const REQUIRE_MAP: Record<string, unknown> = {
  '@fluixi/dom': DOM,
  '@fluixi/reactive/signal': S,
  '@fluixi/core': Fluixi,
  '@fluixi/core/router': RouterNext,
};

function load(source: string): any {
  const from = '@fluixi/dom';
  const options = { importSource: from, signalModule: from, controlFlowModule: from, runtimeModule: from };
  const code = transformTemplates(source, 't.tsx', options)!.code;
  const { code: commonjs } = babel.transformSync(code, { filename: 't.js', configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-modules-commonjs'] })!;
  const exports: Record<string, unknown> = {};
  new Function('exports', 'require', commonjs!)(exports, (id: string) => REQUIRE_MAP[id]);
  return exports;
}

const APP_SRC = `
  import { Show, createContext, lazy } from '@fluixi/core';
  import { Router, Outlet, createMemoryHistory, useRouteData } from '@fluixi/core/router';

  function Read() { const data = useRouteData(); return <div class="page"><p>{data()?.a}</p></div>; }
  function Shown() { const data = useRouteData(); return <Show when={data()}><div class="page"><p>{data().a}</p></div></Show>; }
  function Direct() { const data = useRouteData(); const a = data()?.a; return <div class="page"><p>{a}</p></div>; }
  function Boxed() {
    const data = useRouteData();
    return <div class="layout"><nav>{data()?.menu}</nav><main><Outlet /></main><footer>f</footer></div>;
  }
  const Menu = createContext();
  const Bar = (props) => <nav>{props.menu}</nav>;
  const Foot = () => <footer>f</footer>;
  function Bare() {
    const data = useRouteData();
    return <Menu.Provider value={1}><Bar menu={data()?.menu} /><main><Outlet /></main><Foot /></Menu.Provider>;
  }

  const load = (value) => () => new Promise((done) => setTimeout(() => done(value), 5));
  const state = { down: true };
  export const recover = () => { state.down = false; };
  const failing = () => new Promise((done, fail) => setTimeout(() => (state.down ? fail(new Error('store down')) : done({ a: 1 })), 5));
  const page = (component) => lazy(() => Promise.resolve({ default: component }), { critical: true });
  const under = (path, Layout, data = load({ menu: 'm' })) => ({ path, component: page(Layout), data, children: [
    { path: path + '/read', component: page(Read), data: failing },
    { path: path + '/shown', component: page(Shown), data: failing },
    { path: path + '/direct', component: page(Direct), data: failing },
  ] });
  const broken = () => failing().then(() => ({ menu: 'm' }));
  export const routes = [under('/boxed', Boxed), under('/bare', Bare), under('/boxed-down', Boxed, broken), under('/bare-down', Bare, broken)];
  export function App(props) {
    const history = createMemoryHistory(props?.url ?? window.location.pathname);
    return <Router routes={routes} history={history} />;
  }
`;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const renders = {
  string: (App: any, url: string) => renderRequestAsync(App, { url }),
  stream: (App: any, url: string) => new Response(renderToBodyStream(App, { url })).text(),
};

const urls = ['/boxed', '/bare'].flatMap((layout) => ['/read', '/shown', '/direct'].map((page) => layout + page));
// The first render on a server loads the route modules, the next finds them loaded.
const cases = (['string', 'stream'] as const).flatMap((mode) => urls.flatMap((url) => ['first', 'second'].map((visit) => ({ mode, url, visit }))));
// The layout's own data fails, so the error view stands where the layout would.
const noLayout = cases.filter(({ url }) => url.endsWith('/read')).map((page) => ({ ...page, url: page.url.replace('/read', '-down/read') }));
const pages = new Map<string, string>();
const nameOf = ({ mode, url, visit }: (typeof cases)[number]) => `${mode} ${url} ${visit}`;

// Every page rendered before any hydrates, as in hydrate-route-data.spec.ts.
beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  ensureIntegration();
  let server: any;
  for (const page of [...cases, ...noLayout]) {
    if (page.visit === 'first') server = load(APP_SRC);
    pages.set(nameOf(page), await renders[page.mode](server.App, page.url));
  }
  setServerMode(false);
});
beforeEach(() => resetServerDataCache());

describe('a page whose data fails on the server', () => {
  it.each(cases)('is an error view inside its layout at $url ($mode, $visit render)', (page) => {
    const html = pages.get(nameOf(page))!;
    expect(html).toMatch(/<nav[^>]*>.*m.*<\/nav>/);
    expect(html).toMatch(/<main[^>]*>.*role="alert".*<\/main>/s);
    expect(html).toMatch(/<footer[^>]*>f<\/footer>/);
    expect(html).not.toContain('store down');
  });

  describe.each([true, false])('hydrated with the data still failing: %s', (down) => {
    it.each(cases)('keeps the layout and shows the outcome at $url ($mode, $visit render)', async (page) => {
      window.history.replaceState(null, '', page.url);
      document.body.innerHTML = `<div id="app">${pages.get(nameOf(page))!}</div>`;
      const layout = [...document.querySelectorAll('nav, main, footer')];
      const client = load(APP_SRC);
      if (!down) client.recover();
      await startClient(client.App, { root: '#app', routes: client.routes });
      await wait(150);
      expect([...document.querySelectorAll('nav, main, footer')]).toEqual(layout);
      expect(layout.every((el) => el.isConnected)).toBe(true);
      const main = document.querySelector('main')!;
      expect(main.querySelectorAll('[role=alert]').length).toBe(down ? 1 : 0);
      expect([...main.querySelectorAll('.page')].map((el) => el.textContent)).toEqual(down ? [] : ['1']);
    });
  });

  describe.each([true, false])('in its layout, hydrated with it still failing: %s', (down) => {
    it.each(noLayout)('shows the outcome once at $url ($mode, $visit render)', async (page) => {
      const html = pages.get(nameOf(page))!;
      expect(html).toContain('role="alert"');
      expect(html).not.toContain('<nav');
      window.history.replaceState(null, '', page.url);
      document.body.innerHTML = `<div id="app">${html}</div>`;
      const client = load(APP_SRC);
      if (!down) client.recover();
      await startClient(client.App, { root: '#app', routes: client.routes });
      await wait(150);
      const app = document.querySelector('#app')!;
      expect(app.querySelectorAll('[role=alert]').length).toBe(down ? 1 : 0);
      expect(app.textContent).toBe(down ? 'Something went wrongThis page could not be loaded.' : 'm1f');
    });
  });
});

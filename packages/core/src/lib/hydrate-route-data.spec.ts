// @vitest-environment jsdom
/**
 * A page whose route loads data adopts the server's DOM, like one that loads nothing.
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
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

  function Plain() { return <div class="page"><p>1</p></div>; }
  function Read() { const data = useRouteData(); return <div class="page"><p>{data()?.a}</p></div>; }
  function Shown() { const data = useRouteData(); return <Show when={data()}><div class="page"><p>{data().a}</p></div></Show>; }
  function Boxed() {
    const data = useRouteData();
    return <div class="layout"><nav>{data()?.menu}</nav><main><Outlet /></main><footer>f</footer></div>;
  }
  const Menu = createContext();
  const Bar = (props) => <nav>{props.menu}</nav>;
  const Foot = () => <footer>f</footer>;
  // Nothing of its own around the parts: they sit in the app's root element.
  function Bare() {
    const data = useRouteData();
    return <Menu.Provider value={1}><Bar menu={data()?.menu} /><main><Outlet /></main><Foot /></Menu.Provider>;
  }

  const load = (value) => () => new Promise((done) => setTimeout(() => done(value), 5));
  const page = (component) => lazy(() => Promise.resolve({ default: component }), { critical: true });
  const under = (path, Layout) => ({ path, component: page(Layout), data: load({ menu: 'm' }), children: [
    { path: path + '/plain', component: page(Plain) },
    { path: path + '/read', component: page(Read), data: load({ a: 1 }) },
    { path: path + '/shown', component: page(Shown), data: load({ a: 1 }) },
  ] });
  export const routes = [under('/boxed', Boxed), under('/bare', Bare)];
  export function App(props) {
    const history = createMemoryHistory(props?.url ?? window.location.pathname);
    return <Router routes={routes} history={history} />;
  }
`;

const tick = () => new Promise((r) => setTimeout(r, 0));

const renders = {
  string: (App: any, url: string) => renderRequestAsync(App, { url }),
  stream: (App: any, url: string) => new Response(renderToBodyStream(App, { url })).text(),
};

const urls = ['/boxed', '/bare'].flatMap((layout) => ['/plain', '/read', '/shown'].map((page) => layout + page));
// The first render on a server loads the route modules, the next finds them loaded.
const cases = (['string', 'stream'] as const).flatMap((mode) => urls.flatMap((url) => ['first', 'second'].map((visit) => ({ mode, url, visit }))));
const pages = new Map<string, string>();
const nameOf = ({ mode, url, visit }: (typeof cases)[number]) => `${mode} ${url} ${visit}`;

// Every page rendered before any hydrates: a client tree left from one case would run in the
// server render of the next.
beforeAll(async () => {
  ensureIntegration();
  let server: any;
  for (const page of cases) {
    if (page.visit === 'first') server = load(APP_SRC);
    pages.set(nameOf(page), await renders[page.mode](server.App, page.url));
  }
  setServerMode(false);
});
beforeEach(() => resetServerDataCache());

describe('hydration: a page with route data', () => {
  it.each(cases)('adopts what the server rendered at $url ($mode, $visit render)', async (page) => {
    const html = pages.get(nameOf(page))!;
    expect(html).toContain('class="page"');
    window.history.replaceState(null, '', page.url);
    document.body.innerHTML = `<div id="app">${html}</div>`;
    const elements = [...document.querySelectorAll('#app :not(script)')];
    const client = load(APP_SRC);
    await startClient(client.App, { root: '#app', routes: client.routes });
    await tick();
    await tick();

    const now = [...document.querySelectorAll('#app :not(script)')];
    expect(now.length).toBe(elements.length);
    expect(now.filter((el, i) => el !== elements[i]).map((el) => el.outerHTML)).toEqual([]);
  });
});

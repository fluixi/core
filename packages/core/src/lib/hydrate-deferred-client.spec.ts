// @vitest-environment jsdom
/**
 * `load:client`: the server neither renders nor imports the component, and the browser renders it
 * once the page has hydrated, without disturbing what the server sent around it.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as DOM from '@fluixi/dom';
import * as S from '@fluixi/reactive/signal';
import { renderToStringAsync, setServerMode } from '@fluixi/server';
import { ensureIntegration } from './render/component.js';
import { deferred } from './render/deferred.js';
import * as babel from '@babel/core';
import { transformTemplates } from '@fluixi/compiler/transform';
import * as Fluixi from '@fluixi/core';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

beforeAll(() => ensureIntegration());

function compile(src: string, extra: Record<string, unknown>): any {
  const opts = { importSource: '@fluixi/dom', signalModule: '@fluixi/dom', controlFlowModule: '@fluixi/dom' };
  const step1 = transformTemplates(src, 't.tsx', { ...opts, runtimeModule: opts.signalModule })?.code ?? src;
  const code = babel.transformSync(step1, {
    filename: 't.js',
    configFile: false,
    babelrc: false,
    plugins: [['@babel/plugin-transform-modules-commonjs']],
  })!.code!;
  const m = { exports: {} as any };
  const map: Record<string, unknown> = { '@fluixi/dom': DOM, '@fluixi/reactive/signal': S, '@fluixi/core': Fluixi, ...extra };
  new Function('exports', 'require', 'module', code)(m.exports, (id: string) => {
    if (id in map) return map[id];
    throw new Error('unexpected require: ' + id);
  }, m);
  return m.exports;
}

const widget = () => compile(`export function Widget(props) { return <p class="w">width {props.n}</p>; }`, {});
const page = (lazy: { Lazy: unknown }) =>
  compile(
    `import { Lazy } from 'lazy';
     export function App() {
       const n = $signal(1);
       return <main><Lazy n={n()} /><button onClick={() => n.set(n() + 1)}>more</button></main>;
     }`,
    { lazy },
  );

describe('a load:client component', () => {
  it('sends nothing from the server, then renders in the browser after hydration', async () => {
    const { Widget } = widget();
    let loads = 0;
    // As the two builds compile it: the server's has no code, the browser's imports the module.
    const OnServer = deferred(null, { strategy: { kind: 'client' } });
    const InBrowser = deferred(() => (loads++, Promise.resolve({ default: Widget })), { strategy: { kind: 'client' } });
    let Current: unknown = OnServer;
    const { App } = page({ get Lazy() { return Current; } } as never);

    setServerMode(true);
    const html = await renderToStringAsync(() => App());
    setServerMode(false);
    expect(html).not.toContain('width');
    expect(html).toContain('more');

    Current = InBrowser;
    document.body.innerHTML = `<div id="app">${html}</div>`;
    const container = document.getElementById('app')!;
    const serverButton = container.querySelector('button');
    const warn = vi.spyOn(console, 'warn');
    DOM.beginAppHydration();
    DOM.hydrate(() => App(), container);
    DOM.endAppHydration();
    expect(container.querySelector('p.w')).toBeNull();
    await tick(10);
    DOM.removeUnclaimedKeyed(container);

    expect(loads).toBe(1);
    expect(container.querySelector('button')).toBe(serverButton);
    expect(container.querySelector('main')!.firstElementChild!.className).toBe('w');
    expect(container.textContent).toBe('width 1more');
    serverButton!.click();
    expect(container.textContent).toBe('width 2more');
    expect(warn.mock.calls.filter((c) => /hydrat|mismatch/i.test(String(c[0])))).toEqual([]);
    warn.mockRestore();
  });

  it('never calls its loader on the server, even when it has one', async () => {
    let loads = 0;
    const Lazy = deferred(() => (loads++, Promise.resolve({ default: widget().Widget })), { strategy: { kind: 'client' } });
    const { App } = page({ Lazy });
    setServerMode(true);
    const html = await renderToStringAsync(() => App());
    setServerMode(false);
    expect(loads).toBe(0);
    expect(html).not.toContain('width');
  });

  it('renders once loaded on a page built in the browser, without suspending it', async () => {
    const Lazy = deferred(() => Promise.resolve({ default: widget().Widget }), { strategy: { kind: 'client' } });
    const { App } = page({ Lazy });
    const host = document.createElement('div');
    S.createRoot(() => DOM.insert(host, App()));
    expect(host.textContent).toBe('more');
    await tick(5);
    expect(host.textContent).toBe('width 1more');
  });
});

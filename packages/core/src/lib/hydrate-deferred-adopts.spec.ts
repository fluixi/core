// @vitest-environment jsdom
/**
 * A deferred component (`load:`) whose code arrives after the page hydrated takes over the
 * server nodes it kept, as hydration does: the same nodes, its events and reactive parts wired
 * on them. Rendering fresh would drop them, and with them focus, scroll and any state the browser
 * keeps on a node.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import * as DOM from '@fluixi/dom';
import * as S from '@fluixi/reactive/signal';
import { renderToStringAsync, setServerMode } from '@fluixi/server';
import { ensureIntegration } from './render/component.js';
import { deferred, type LoadStrategy } from './render/deferred.js';
import * as babel from '@babel/core';
import { transformTemplates } from '@fluixi/compiler/transform';
import * as Fluixi from '@fluixi/core';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

beforeAll(() => ensureIntegration());
afterEach(() => {
  vi.unstubAllGlobals();
  delete (globalThis as { __FX_DATA__?: unknown }).__FX_DATA__;
});

/** The page's data block, as the server wrote it. */
const dataBlock = (html: string) => new DOMParser().parseFromString(html, 'text/html').getElementById('__FX_DATA__')?.textContent ?? null;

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

const CLICK: LoadStrategy = { kind: 'interaction', events: ['click'] };

/** Renders `widget` on the server, hydrates the page, and returns before the code is loaded. */
async function serverThenHydrate(widget: string, strategy: LoadStrategy = CLICK, extra: Record<string, unknown> = {}) {
  const mod = compile(widget, extra);
  let renders = 0;
  const Widget = () => (renders++, mod.Widget());
  const Lazy = deferred(() => Promise.resolve({ default: Widget }), { strategy });
  const { App } = compile(`import { Lazy } from 'lazy'; export function App() { return <main><Lazy /><span>after</span></main>; }`, { lazy: { Lazy } });

  setServerMode(true);
  const html = await renderToStringAsync(() => App());
  setServerMode(false);
  renders = 0;

  document.body.innerHTML = `<div id="app">${html}</div>`;
  // Each test is a page of its own in one document, and the data block is read once per page:
  // the global, read every time, carries this page's.
  const block = dataBlock(html);
  (globalThis as { __FX_DATA__?: unknown }).__FX_DATA__ = block ? JSON.parse(block) : undefined;
  const container = document.getElementById('app')!;
  const warn = vi.spyOn(console, 'warn');
  DOM.beginAppHydration();
  DOM.hydrate(() => App(), container);
  DOM.endAppHydration();
  await tick();
  DOM.removeUnclaimedKeyed(container);
  return { container, renders: () => renders, warn };
}

const COUNTER = `import { createSignal } from '@fluixi/reactive/signal';
  export function Widget() {
    const [n, setN] = createSignal(0);
    return <p class="w"><button onClick={() => setN(n() + 1)}>add</button><span class="n">{n()}</span></p>;
  }`;

describe('a deferred component loaded after hydration', () => {
  it('adopts the server nodes instead of rendering new ones', async () => {
    const { container, renders, warn } = await serverThenHydrate(COUNTER);
    const p = container.querySelector('p.w')!;
    const button = container.querySelector('button')!;
    const count = container.querySelector('span.n')!;

    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await tick(10);
    expect(renders()).toBe(1);
    expect(container.querySelector('p.w')).toBe(p);
    expect(container.querySelector('button')).toBe(button);
    expect(container.querySelector('span.n')).toBe(count);
    expect(container.textContent).toBe('add1after');
    expect(warn).not.toHaveBeenCalled();
  });

  it('wires its events and reactive parts on them', async () => {
    const { container } = await serverThenHydrate(COUNTER);
    const button = container.querySelector('button')!;
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await tick(10);
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await tick();
    expect(container.querySelector('span.n')!.textContent).toBe('2');
    expect(container.querySelectorAll('p.w').length).toBe(1);
  });

  it('adopts every node of a fragment', async () => {
    const { container } = await serverThenHydrate(`export function Widget() { return <><i class="a">a</i><b class="b">b</b></>; }`);
    const a = container.querySelector('i.a')!;
    const b = container.querySelector('b.b')!;
    a.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await tick(10);
    expect(container.querySelector('i.a')).toBe(a);
    expect(container.querySelector('b.b')).toBe(b);
    expect(container.textContent).toBe('abafter');
  });

  it('adopts keyed items of a list', async () => {
    const { container } = await serverThenHydrate(`import { For } from '@fluixi/dom';
      export function Widget() { return <ul class="w"><For each={['x', 'y']}>{(item) => <li>{item}</li>}</For></ul>; }`);
    const items = [...container.querySelectorAll('li')];
    items[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await tick(10);
    expect([...container.querySelectorAll('li')]).toEqual(items);
    expect(container.textContent).toBe('xyafter');
  });

  it('replaces what no longer matches, leaving one copy', async () => {
    const flag = { client: false };
    const { container } = await serverThenHydrate(`import { flag } from 'flag';
      export function Widget() { return flag.client ? <section class="c"><b>client</b></section> : <p class="w"><i>server</i></p>; }`, CLICK, { flag: { flag } });
    flag.client = true;
    container.querySelector('p.w')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await tick(10);
    expect(container.querySelectorAll('p.w').length).toBe(0);
    expect(container.querySelectorAll('section.c').length).toBe(1);
    expect(container.textContent).toBe('clientafter');
  });

  it('reads its resources from the server data instead of fetching again', async () => {
    const fetches = { count: 0 };
    const { container } = await serverThenHydrate(`import { createResource } from '@fluixi/reactive/signal';
      import { fetches } from 'fetches';
      export function Widget() {
        const [data] = createResource(() => (fetches.count++, new Promise((r) => setTimeout(() => r('from server'), 1))));
        return <p class="w">{data()}</p>;
      }`, CLICK, { fetches: { fetches } });
    expect(container.querySelector('p.w')!.textContent).toBe('from server');
    fetches.count = 0;
    container.querySelector('p.w')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await tick(20);
    expect(fetches.count).toBe(0);
    expect(container.querySelector('p.w')!.textContent).toBe('from server');
  });

  it('still renders fresh when the page reached it in the browser', async () => {
    const mod = compile(COUNTER, {});
    const Lazy = deferred(() => Promise.resolve({ default: mod.Widget }), { strategy: { kind: 'idle' } });
    const { App } = compile(`import { Lazy } from 'lazy'; export function App() { return <main><Lazy /></main>; }`, { lazy: { Lazy } });
    document.body.innerHTML = '<div id="app"></div>';
    const container = document.getElementById('app')!;
    DOM.render(() => App(), container);
    await tick(20);
    expect(container.textContent).toBe('add0');
  });
});

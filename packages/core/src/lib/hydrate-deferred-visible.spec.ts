// @vitest-environment jsdom
/**
 * `load:visible` on a component the server rendered watches every element of that content that
 * has a box. An element with `display: contents` (a `<fluixi-boundary>`, a layout wrapper) has
 * none, so an IntersectionObserver on it never reports: the code would never load.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import * as DOM from '@fluixi/dom';
import * as S from '@fluixi/reactive/signal';
import { renderToStringAsync, setServerMode } from '@fluixi/server';
import { ensureIntegration } from './render/component.js';
import { deferred } from './render/deferred.js';
import * as babel from '@babel/core';
import { transformTemplates } from '@fluixi/compiler/transform';
import * as Fluixi from '@fluixi/core';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** Like the browser's: reports only for an element it observes, when the test scrolls it in. */
class FakeObserver {
  static all: FakeObserver[] = [];
  targets = new Set<Element>();
  constructor(private callback: IntersectionObserverCallback) {
    FakeObserver.all.push(this);
  }
  observe(el: Element) {
    this.targets.add(el);
  }
  disconnect() {
    this.targets.clear();
  }
  static scrollIn(el: Element) {
    for (const o of FakeObserver.all) {
      if (o.targets.has(el)) o.callback([{ target: el, isIntersecting: true } as unknown as IntersectionObserverEntry], o as never);
    }
  }
}

beforeAll(() => ensureIntegration());
afterEach(() => {
  vi.unstubAllGlobals();
  FakeObserver.all = [];
});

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

async function hydrateVisible(widgetBody: string) {
  vi.stubGlobal('IntersectionObserver', FakeObserver);
  const widget = compile(`export function Widget() { return ${widgetBody}; }`, {});
  let renders = 0;
  const Widget = () => (renders++, widget.Widget());
  const Lazy = deferred(() => Promise.resolve({ default: Widget }), { strategy: { kind: 'visible' } });
  const { App } = compile(`import { Lazy } from 'lazy'; export function App() { return <main><Lazy /></main>; }`, { lazy: { Lazy } });

  setServerMode(true);
  const html = await renderToStringAsync(() => App());
  setServerMode(false);
  renders = 0;

  document.body.innerHTML = `<div id="app">${html}</div>`;
  const container = document.getElementById('app')!;
  DOM.beginAppHydration();
  DOM.hydrate(() => App(), container);
  DOM.endAppHydration();
  await tick();
  DOM.removeUnclaimedKeyed(container);
  return { container, renders: () => renders };
}

describe('load:visible while the page hydrates', () => {
  it('watches through an element with display: contents', async () => {
    const { container, renders } = await hydrateVisible(`<div style="display: contents"><p class="w">widget</p></div>`);
    expect(renders()).toBe(0);
    FakeObserver.scrollIn(container.querySelector('p.w')!);
    await tick(10);
    expect(renders()).toBe(1);
    expect(container.querySelectorAll('p.w').length).toBe(1);
  });

  it('loads when any of its elements comes into view, not only the first', async () => {
    const { container, renders } = await hydrateVisible(`<><i class="a">a</i><p class="w">widget</p></>`);
    FakeObserver.scrollIn(container.querySelector('p.w')!);
    await tick(10);
    expect(renders()).toBe(1);
  });

  it('does not load before any of them is in view', async () => {
    const { renders } = await hydrateVisible(`<div style="display: contents"><p class="w">widget</p></div>`);
    await tick(10);
    expect(renders()).toBe(0);
  });
});

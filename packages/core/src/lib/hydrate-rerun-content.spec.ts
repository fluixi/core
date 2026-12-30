// @vitest-environment jsdom
/**
 * Content that reads a resource where it is written: the server builds it again when the data is
 * there, the browser builds it once. Both must give its elements, and those after it, the same keys.
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import * as babel from '@babel/core';
import * as DOM from '@fluixi/dom';
import { transformTemplates } from '@fluixi/compiler/transform';
import { renderToStringAsync, setServerMode } from '@fluixi/server';
import * as Fluixi from '@fluixi/core';
import * as S from '@fluixi/reactive/signal';
import { ensureIntegration } from './render/component.js';
import { resetServerDataCache } from '../../../dom/src/lib/dom/server/fx-data.js';

const row = `<div class={'t' + i} data-row={p}><b>{p}</b>{p === 'q' ? <i>q</i> : <u>-</u>}</div>`;
const contents: Record<string, string> = {
  'a list with a default': `{() => (data()?.list ?? items).map((p, i) => ${row})}`,
  'a list or nothing': `{() => data()?.list.map((p, i) => ${row})}`,
  'a list in an element of its own': `{() => { const list = data()?.list ?? []; return <div class="grid">{list.map((p, i) => ${row})}</div>; }}`,
  'a list read while it loads': `{() => data.loading ? <em>...</em> : <div class="grid">{data.latest.list.map((p, i) => ${row})}</div>}`,
  'a conditional': `{data() ? <div class={data().list[0]}>a</div> : <div class="none">b</div>}`,
  'a component': `{() => data() ? <Card text={data().list[0]} /> : <Card text="none" />}`,
  'a component with a resource': `{() => data() ? <Late /> : <p class="none">-</p>}`,
  'Show with a fallback': `<Show when={data()} fallback={<div class="none">-</div>}><div class={data().list[0]}>a</div></Show>`,
  'Show with a render function': `<Show when={data()} fallback={<Card text="none" />}>{(value) => <Card text={value.list[0]} />}</Show>`,
  'For': `<For each={data()?.list ?? items}>{(p) => <div class={p}><b>{p}</b></div>}</For>`,
  'Switch': `<Switch fallback={<div class="none">-</div>}><Match when={data()}><div class={data().list[0]}>a</div></Match></Switch>`,
};

const source = (body: string) => `
  import { For, Match, Show, Switch, resource } from '@fluixi/core';
  const items = ['x', 'y', 'z', 'q'];
  const later = (value) => new Promise((done) => setTimeout(() => done(value), 3));
  const Card = (props) => <section class={props.text}><h2>{props.text}</h2></section>;
  const Late = () => { const more = resource(() => later('more')); return <div class="late">{more()}{() => more() ? <b class={more()}>m</b> : <i>-</i>}</div>; };
  export const App = () => {
    const data = resource(() => later({ list: ['p', 'q', 'r'] }));
    return <main>{items.map((p, i) => ${row})}${body}{items.map((p, i) => ${row})}<div class={items[0]}>after</div><Card text="last" /></main>;
  };
`;

// Every page rendered before any hydrates: a tree left from one case would run in the next render.
const pages = new Map<string, string>();
beforeAll(async () => {
  ensureIntegration();
  for (const body of Object.values(contents)) {
    const { App } = compile(source(body));
    pages.set(body, await renderToStringAsync(() => App()));
  }
  setServerMode(false);
});
beforeEach(() => resetServerDataCache());

describe('hydrating content built again on the server', () => {
  it.each(Object.entries(contents))('%s', async (_name, body) => {
    const container = document.createElement('div');
    container.innerHTML = pages.get(body)!;
    document.body.replaceChildren(container);
    const elements = [...container.querySelectorAll('main *')];
    const text = container.querySelector('main')!.textContent;
    const client = compile(source(body));
    DOM.hydrate(() => client.App(), container);
    await new Promise((done) => setTimeout(done, 20));

    expect(container.querySelector('main')!.textContent).toBe(text);
    expect([...container.querySelectorAll('main *')].filter((el, i) => el !== elements[i]).map((el) => el.outerHTML)).toEqual([]);
    const keys = elements.map((el) => el.getAttribute('data-hk')).filter(Boolean);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

function compile(code: string): any {
  const from = '@fluixi/dom';
  const options = { importSource: from, signalModule: from, controlFlowModule: from, runtimeModule: from };
  const { code: commonjs } = babel.transformSync(transformTemplates(code, 't.tsx', options)!.code, { filename: 't.js', configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-modules-commonjs'] })!;
  const modules: Record<string, unknown> = { '@fluixi/dom': DOM, '@fluixi/core': Fluixi, '@fluixi/reactive/signal': S };
  const exports: Record<string, unknown> = {};
  new Function('exports', 'require', commonjs!)(exports, (id: string) => modules[id]);
  return exports;
}

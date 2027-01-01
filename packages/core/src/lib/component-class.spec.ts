// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import * as DOM from '@fluixi/dom';
import { renderToStringAsync } from '@fluixi/dom/server';
import * as S from '@fluixi/reactive/signal';
import { ensureIntegration } from './render/component.js';
import * as babel from '@babel/core';
import { transformTemplates } from '@fluixi/compiler/transform';
import * as Fluixi from '@fluixi/core';

beforeAll(() => ensureIntegration());

function compile(source: string): any {
  const opts = { importSource: '@fluixi/dom', signalModule: '@fluixi/dom', controlFlowModule: '@fluixi/dom' };
  const result = transformTemplates(source, '/app/src/app.tsx', { ...opts, runtimeModule: opts.signalModule, sourceRoot: '/app' });
  const code = babel.transformSync(result!.code, {
    filename: 't.js', configFile: false, babelrc: false,
    plugins: [['@babel/plugin-transform-modules-commonjs']],
  })!.code!;
  const m = { exports: {} as any };
  const map: Record<string, unknown> = { '@fluixi/dom': DOM, '@fluixi/reactive/signal': S, '@fluixi/core': Fluixi };
  const req = (id: string) => { if (id in map) return map[id]; throw new Error('unexpected require: ' + id); };
  new Function('exports', 'require', 'module', code)(m.exports, req, m);
  return m.exports;
}

const source = (card: string, use: string) => `
  import { createSignal } from '@fluixi/reactive/signal';
  import { html } from '@fluixi/core';
  export const [name, setName] = createSignal('a');
  function Card(props) { ${card} }
  export function App() { return ${use}; }
`;

const uses: [form: string, use: string][] = [
  ['in JSX', '<Card class={name()} />'],
  ['in a template', 'html`<${Card} class=${name()} />`'],
];
const reads: [way: string, card: string][] = [
  ['reads it', 'return <p class={props.class} />;'],
  ['spreads its props', 'return <p {...props} />;'],
  ['spreads them over a class of its own that is unset', 'return <p class={undefined} {...props} />;'],
  ['destructures it', 'const { class: given, ...rest } = props; return <p {...rest} class={given} />;'],
];

describe.each(uses)('a class given to a component %s', (_, use) => {
  it.each(reads)('reaches a component that %s, and follows', async (_, card) => {
    const { App, setName } = compile(source(card, use));
    const host = document.createElement('div');
    const dispose = DOM.render(() => App(), host);
    const p = host.querySelector('p')!;
    expect(p.className).toBe('a');
    setName('b');
    await S.flush();
    expect(p.className).toBe('b');
    dispose();
  });

  it('gives way to the class of the element it is spread on', async () => {
    const { App, setName } = compile(source('return <p {...props} class="own" />;', use));
    const host = document.createElement('div');
    const dispose = DOM.render(() => App(), host);
    setName('b');
    await S.flush();
    expect(host.querySelector('p')!.className).toBe('own');
    dispose();
  });
});

it('keeps the name a component is given', () => {
  const { App, seen } = compile(`
    export const seen = [];
    function Card(props) { seen.push(Object.keys(props)); return null; }
    export const App = () => <><Card class="a" /><Card className="a" /></>;
  `);
  DOM.render(() => App(), document.createElement('div'))();
  expect(seen).toEqual([['class'], ['className']]);
});

it('writes the class on the server', async () => {
  const { App } = compile(source('return <p {...props} />;', '<Card class={name()} />'));
  expect(await renderToStringAsync(() => App())).toContain('class="a"');
});

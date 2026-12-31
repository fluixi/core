// @vitest-environment jsdom
import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as DOM from '@fluixi/dom';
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



/** Every place such a component can sit in, and whether what shows it is on from the start. */
const PLACES: Record<string, [jsx: string, shown: boolean]> = {
  'alone in an element': ['<main><Page /></main>', true],
  'beside others': ['<main><h1>x</h1><Page /><Late /></main>', true],
  'in a fragment': ['<><Page /><Late /></>', true],
  'returned by a component': ['<main><Outer /></main>', true],
  'passed as children': ['<main><Box><Page /></Box></main>', true],
  'in a For': ['<main><For each={[1]}>{() => <Page />}</For></main>', true],
  'in a Show': ['<main><Show when={shown()}><Page /></Show></main>', true],
  'in a Show that opens later': ['<main><Show when={shown()} fallback={<i>no</i>}><Page /></Show></main>', false],
  'in a Show, beside others': ['<main><Show when={shown()}><Page /><Late /></Show></main>', true],
  'in a Match': ['<main><Switch><Match when={shown()}><Page /></Match></Switch></main>', true],
  'in a Suspense': ['<main><Suspense fallback={<i>wait</i>}><Page /></Suspense></main>', true],
  'loaded lazily': ['<main><LazyPage /></main>', true],
  'loaded lazily in a Show in a Suspense': ['<main><Suspense fallback={<i>wait</i>}><Show when={shown()} fallback={<i>no</i>}><LazyPage /></Show></Suspense></main>', false],
};
const OUTPUTS: Record<string, string> = {
  'a function': '() => open() ? <Active /> : <Closed />',
  'a fragment of one expression': '<>{() => open() ? <Active /> : <Closed />}</>',
  'a Show': '<Show when={open()} fallback={<Closed />}><Active /></Show>',
};

const source = (place: string, shown: boolean, output: string) => `
  import { createSignal } from '@fluixi/reactive/signal';
  import { For, Match, Show, Suspense, Switch, lazy } from '@fluixi/core';
  export const [open, setOpen] = createSignal(true);
  export const [shown, setShown] = createSignal(${shown});
  const Active = () => <p>active</p>;
  const Closed = () => <p>closed</p>;
  const Late = () => null;
  function Page() { return ${output}; }
  const Outer = () => <Page />;
  function Box(props) { return <section>{props.children}</section>; }
  const LazyPage = lazy(() => new Promise((r) => setTimeout(() => r({ default: Page }), 5)));
  export function App() { return ${place}; }
`;

describe.each(Object.entries(OUTPUTS))('a component whose whole output is %s', (_, output) => {
  it.each(Object.entries(PLACES))('keeps changing %s', async (_, [place, shown]) => {
    const { App, setOpen, setShown } = compile(source(place, shown, output));
    const container = document.createElement('div');
    const dispose = DOM.render(() => App(), container);
    setShown(true);
    await vi.waitFor(() => expect(container.textContent).toMatch(/^x?active$/));
    for (const [value, text] of [[false, /^x?closed$/], [true, /^x?active$/]] as const) {
      setOpen(value);
      await S.flush();
      expect(container.textContent).toMatch(text);
    }
    dispose();
  });
});

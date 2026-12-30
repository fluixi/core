// @vitest-environment jsdom
/**
 * `{open && <A/>}<B/>` as the children of an element with spread props: `B` is built while the
 * array is, before `A` is read, and left hydration past the nodes of `A`. `A` was then built
 * last, a second copy after its siblings. Found in a page layout with a header and a footer.
 */
import { describe, it, expect, beforeAll, vi, afterEach } from 'vitest';
import * as DOM from '@fluixi/dom';
import * as S from '@fluixi/reactive/signal';
import { renderToStringAsync, setServerMode } from '@fluixi/server';
import { ensureIntegration } from './render/component.js';
import * as babel from '@babel/core';
import { transformTemplates } from '@fluixi/compiler/transform';
import * as Fluixi from '@fluixi/core';

const tick = () => new Promise((r) => setTimeout(r, 0));

beforeAll(() => ensureIntegration());
afterEach(() => vi.restoreAllMocks());

const source = (body: string) => `
  import { For, Show, signal } from '@fluixi/core';
  const props = {};
  export const open = signal(true);
  const Box = (p) => <div {...props}>{p.children}</div>;
  const Head = (p) => <header {...props}>{p.children}</header>;
  const Body = (p) => <section {...props}>{p.children}</section>;
  const Foot = (p) => <footer {...props}>{p.children}</footer>;
  const Field = () => <input {...props} />;
  const Parts = () => <>{open() && <Head>1</Head>}<Body>2</Body>{open() && <Foot>3</Foot>}</>;
  export const App = () => <main>${body}</main>;
`;

const parts = '{open() && <Head>1</Head>}<Body>2</Body>{open() && <Foot>3</Foot>}';

const layouts: Record<string, string> = {
  'an element with spread props': `<Box>${parts}</Box>`,
  'text between them': `<Box>a {open() && <Head>1</Head>} b <Body>2</Body> c {open() && <Foot>3</Foot>}</Box>`,
  'elements without content': `<Box>{open() && <Head>1</Head>}<Field />{open() && <Foot>3</Foot>}<Field /></Box>`,
  'siblings before and after': `<section {...props}><b>0</b><Box>${parts}</Box>${parts}</section>`,
  'one inside the other': `<Box>{open() && <Head>${parts}</Head>}<Body>${parts}</Body>{open() && <Foot>4</Foot>}</Box>`,
  'a component returning a fragment': `<Box><Parts /></Box>`,
  'a function returning a fragment': `<Box>{() => <>${parts}</>}</Box>`,
  'Show, with siblings': `<Box><Body>0</Body><Show when={open()}>${parts}</Show><Body>4</Body></Box>`,
  'For': `<Box><For each={[1, 2]}>{(n) => <>{open() && <Head>{n}</Head>}<Body>2</Body>{open() && <Foot>3</Foot>}</>}</For></Box>`,
};

describe('hydrating conditional content around content that is always there', () => {
  for (const [name, body] of Object.entries(layouts)) {
    it(name, async () => {
      const server = compile(source(body));
      setServerMode(true);
      const html = await renderToStringAsync(() => server.App());
      setServerMode(false);
      const container = document.createElement('div');
      container.innerHTML = html;
      document.body.replaceChildren(container);
      const nodes = [...container.querySelectorAll('*')];
      const text = container.textContent;

      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const client = compile(source(body));
      DOM.hydrate(() => client.App(), container);
      await tick();
      expect(warn).not.toHaveBeenCalled();
      expect(container.textContent).toBe(text);
      expect([...container.querySelectorAll('*')]).toEqual(nodes);

      // Closed and opened again, everything is back in its place.
      client.open.set(false);
      await tick();
      expect(container.querySelector('header')).toBeNull();
      client.open.set(true);
      await tick();
      expect(container.textContent).toBe(text);
    });
  }
});

function compile(src: string): any {
  const opts = { importSource: '@fluixi/dom', signalModule: '@fluixi/dom', controlFlowModule: '@fluixi/dom' };
  const step1 = transformTemplates(src, 't.tsx', { ...opts, runtimeModule: opts.signalModule })?.code ?? src;
  const code = babel.transformSync(step1, {
    filename: 't.js',
    configFile: false,
    babelrc: false,
    plugins: [['@babel/plugin-transform-modules-commonjs']],
  })!.code!;
  const m = { exports: {} as any };
  const map: Record<string, unknown> = { '@fluixi/dom': DOM, '@fluixi/reactive/signal': S, '@fluixi/core': Fluixi };
  const req = (id: string) => {
    if (id in map) return map[id];
    throw new Error('unexpected require: ' + id);
  };
  new Function('exports', 'require', 'module', code)(m.exports, req, m);
  return m.exports;
}

// @vitest-environment jsdom
/**
 * A literal on a custom element has the same type whatever else is on the tag, in a fresh render
 * and on markup from the server.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as babel from '@babel/core';
import * as DOM from '@fluixi/dom';
import { transformTemplates } from '@fluixi/compiler/transform';
import { renderToString, setServerMode } from '@fluixi/server';
import { ensureIntegration } from './render/component.js';

beforeAll(() => ensureIntegration());

const tags: Record<string, string> = {
  'literals only': `<my-box padding={24} open closed={false} label="a" />`,
  'a listener': `<my-box padding={24} open closed={false} label="a" onClick={() => {}} />`,
  'a dynamic prop': `<my-box padding={24} open closed={false} label="a" size={size()} />`,
};

describe.each(Object.entries(tags))('literals on a custom element with %s', (_name, tag) => {
  const App = () => compile(`const size = () => 1; export const App = () => <main>${tag}</main>;`).App();
  const values = (root: ParentNode) => {
    const box = root.querySelector('my-box') as unknown as Record<string, unknown>;
    return { padding: box.padding, open: box.open, closed: box.closed };
  };
  const written = { padding: 24, open: true, closed: false };

  it('are properties in a fresh render', () => {
    const container = document.createElement('div');
    DOM.render(App, container);
    expect(values(container)).toEqual(written);
  });

  it('are attributes from the server, and properties once hydrated', () => {
    setServerMode(true);
    const html = renderToString(App);
    setServerMode(false);
    const container = document.createElement('div');
    container.innerHTML = html;
    const box = container.querySelector('my-box')!;
    expect(box.getAttribute('padding')).toBe('24');
    expect(box.getAttribute('open')).toBe('');
    expect(box.hasAttribute('closed')).toBe(false);
    DOM.hydrate(App, container);
    expect(container.querySelector('my-box')).toBe(box);
    expect(values(container)).toEqual(written);
  });
});

function compile(source: string): any {
  const from = '@fluixi/dom';
  const options = { importSource: from, signalModule: from, controlFlowModule: from, runtimeModule: from };
  const code = transformTemplates(source, 't.tsx', options)!.code;
  const { code: commonjs } = babel.transformSync(code, { filename: 't.js', configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-modules-commonjs'] })!;
  const exports: Record<string, unknown> = {};
  new Function('exports', 'require', commonjs!)(exports, () => DOM);
  return exports;
}

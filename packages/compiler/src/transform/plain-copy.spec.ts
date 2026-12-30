/** Which templates are copied with `cloneNode`: `_fxTemplate(html, true)`, or the last argument of `templateNode`. */
import { describe, expect, it } from 'vitest';
import { transformTemplates } from './templates.js';

const compile = (jsx: string, options: Record<string, unknown> = { hydratable: false }) =>
  transformTemplates(`export const render = (p) => ${jsx};`, 't.tsx', options)!.code;
/** One entry per hoisted template, in order. */
const plain = (code: string) =>
  [...code.matchAll(/_fxTemplate\("(?:[^"\\]|\\.)*"(, true)?\)/g)].map((match) => !!match[1]);

/** The same for hydratable output, one entry per call. */
const plainCalls = (code: string) =>
  [...code.matchAll(/\btemplateNode\(([^()]*)\)/g)].map((match) => /, true$/.test(match[1] ?? '') && match[1]!.split(', ').length > 5);

describe('templates copied with cloneNode', () => {
  it.each([
    ['static markup', '<p class="a"><b>x</b></p>'],
    ['text and component holes', '<p>{p.name} <b>{p.children}</b><p.Row /></p>'],
    ['attributes, classes and styles', '<p id={p.id} classList={{ on: p.on }} style={{ color: p.color }}>x</p>'],
    ['events', '<button onClick={() => p.go()} on:toggle={p.toggle}>x</button>'],
    ['a custom element, which is a hole', '<div><x-card /></div>'],
  ])('%s', (_, jsx) => {
    expect(plain(compile(jsx))).toEqual([true]);
    expect(plainCalls(compile(jsx, {}))).toEqual([true]);
  });

  it.each([
    ['a ref', '<p ref={p.el}>x</p>'],
    ['a ref further down', '<div><p><b ref={p.el}>x</b></p></div>'],
    ['a directive', '<p use={p.tip}>x</p>'],
    ['a property binding', '<input prop:value={p.value} />'],
    ['an image', '<div><img src="a.png" /></div>'],
    ['an iframe with a bound source', '<iframe src={p.src}></iframe>'],
    ['a customized built-in', '<button is="x-button">x</button>'],
  ])('not with %s', (_, jsx) => {
    expect(plain(compile(jsx))).toEqual([false]);
    expect(plainCalls(compile(jsx, {}))).toEqual([false]);
  });

  it('keeps both copies of the same markup apart', () => {
    const code = compile('[<p>{p.a}</p>, <p ref={p.el}>{p.b}</p>]');
    expect(plain(code).sort()).toEqual([false, true]);
  });

  it('shares one string between both copies in hydratable output', () => {
    const code = compile('[<p>{p.a}</p>, <p ref={p.el}>{p.b}</p>]', {});
    expect(plainCalls(code)).toEqual([true, false]);
    expect(code.match(/const _fxTmpl\$/g)).toHaveLength(1);
  });
});

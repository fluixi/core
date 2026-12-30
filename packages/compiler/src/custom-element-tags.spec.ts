/**
 * The compiler says which tags are custom elements.
 *
 * A dash in the tag is the whole rule, and the tag is known while compiling, so the
 * runtime is told rather than left to read it back off the node. It still checks when
 * nothing told it, which is what keeps a hand-written `spread` call correct.
 */
import { describe, expect, it } from 'vitest';
import { transformTemplates } from './transform/templates.js';

const compile = (source: string): string =>
  transformTemplates(source, 'test.tsx', { runtimeModule: '@fluixi/dom' })?.code ?? '';

describe('isCustomElement in the emitted spread', () => {
  it('is set for a dash tag', () => {
    const out = compile('const v = html`<my-counter count=${n}></my-counter>`;');
    expect(out).toContain('isCustomElement: true');
  });

  it('is absent for a plain element', () => {
    const out = compile('const v = html`<div title=${n}></div>`;');
    expect(out).not.toContain('isCustomElement');
  });

  it('is set for a namespaced tag, which is still a custom element', () => {
    const out = compile('const v = html`<ion-button size=${n}></ion-button>`;');
    expect(out).toContain('isCustomElement: true');
  });

  it('does not appear when every attribute is a string', () => {
    // Strings are written straight onto the element and never reach `spread`, so there
    // is nothing to flag.
    const out = compile('const v = html`<my-counter count="3"></my-counter>`;');
    expect(out).not.toContain('isCustomElement');
  });
});

describe('accessors in the emitted spread', () => {
  it('names the props wrapped as accessors and leaves a plain function out', () => {
    const out = compile('const v = <my-form action={submit} labels={labels()} />;');
    expect(out).toContain('accessors: ["labels"]');
  });
});

describe('literals on a custom element', () => {
  const props = (source: string): string => /props: (\{.*?\}),/.exec(compile(source))?.[1] ?? '';

  it('sends a number, a boolean and null through spread, which sets them as properties', () => {
    expect(props('const v = <my-box padding={24} />;')).toBe('{ padding: 24 }');
    expect(props('const v = <my-box open={false} />;')).toBe('{ open: false }');
    expect(props('const v = <my-box open />;')).toBe('{ open: true }');
    expect(props('const v = <my-box value={null} />;')).toBe('{ value: null }');
  });

  it('sets the same value with a listener beside it', () => {
    expect(props('const v = <my-box padding={24} onClick={go} />;')).toContain('padding: 24');
  });

  it('writes strings on a custom element, and any literal on a plain one, as attributes', () => {
    expect(compile('const v = <my-box label="a" />;')).toContain('setAttribute("label", "a")');
    expect(compile('const v = <p tabindex={0}>{x()}</p>;')).not.toContain('spread(');
  });

  it('keeps a null passed to a component', () => {
    expect(compile('const v = <Box value={null} />;')).toContain('value: null');
  });
});

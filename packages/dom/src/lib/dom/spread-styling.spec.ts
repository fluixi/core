// @vitest-environment jsdom
/** `class`, `classList` and `style` of spread props follow what they read, as other props do. */
import { describe, expect, it } from 'vitest';
import { createRoot, signal } from '@fluixi/reactive/signal';
import { mergeProps, splitProps } from './merge-props.js';
import { applyProps, spread } from './props.js';

type Props = Record<string, any>;

const ways: Record<string, (element: Element, props: Props) => void> = {
  spread: (element, props) => void spread({ element, props, skipChildren: true }),
  applyProps: (element, props) => applyProps(element, props),
};

const forms: Record<string, (key: string, read: () => unknown) => Props> = {
  'a getter': (key, read) => ({ get [key]() { return read(); } }),
  'an accessor': (key, read) => ({ [key]: read }),
  'a merged source': (key, read) => mergeProps(() => ({ [key]: read() }), { 'data-a': '' } as Props),
  'a split merge': (key, read) => splitProps(mergeProps({ get [key]() { return read(); } } as Props), ['other' as never])[1] as Props,
};

describe.each(Object.keys(ways))('%s', (way) => {
  const apply = (props: Props, markup = '<p></p>') => {
    const host = document.createElement('div');
    host.innerHTML = markup;
    const el = host.firstElementChild as HTMLElement;
    ways[way](el, props);
    return el;
  };

  /** An element's own class is compiled to `className`; one from a component's props is `class`. */
  describe('class and className together', () => {
    const merged = (...sources: [string, () => unknown][]) =>
      mergeProps(...sources.map(([key, read]) => ({ get [key]() { return read(); } }) as Props));

    it.each([['class', 'className'], ['className', 'class']])('%s then %s: the later wins, whichever moves', (first, second) => {
      createRoot(() => {
        const a = signal<unknown>('a');
        const b = signal<unknown>('b');
        const el = apply(merged([first, () => a()], [second, () => b()]));
        expect(el.className).toBe('b');
        a.set('a2');
        expect(el.className).toBe('b');
        b.set('b2');
        expect(el.className).toBe('b2');
        b.set(undefined);
        expect(el.className).toBe('a2');
        a.set('a3');
        expect(el.className).toBe('a3');
      });
    });

    it('takes plain values too', () => {
      expect(apply({ class: 'a', className: 'b' }).className).toBe('b');
      expect(apply({ class: 'a', className: undefined }).className).toBe('a');
      expect(apply({ class: () => 'a', className: undefined }).className).toBe('a');
    });
  });

  for (const [form, make] of Object.entries(forms)) {
    it.each(['class', 'className'])(`updates %s from ${form}`, (key) => {
      createRoot((dispose) => {
        const name = signal<unknown>('a');
        const el = apply(make(key, () => name()));
        expect(el.className).toBe('a');
        name.set('b');
        expect(el.className).toBe('b');
        name.set({ c: true, d: false });
        expect(el.className).toBe('c');
        name.set(undefined);
        expect(el.hasAttribute('class')).toBe(false);
        dispose();
        name.set('late');
        expect(el.hasAttribute('class')).toBe(false);
      });
    });

    it(`applies a class that starts undefined, from ${form}`, () => {
      createRoot(() => {
        const name = signal<string | undefined>(undefined);
        const el = apply(make('class', () => name()), '<p class="markup"></p>');
        expect(el.className).toBe('markup');
        name.set('a');
        expect(el.className).toBe('a');
      });
    });

    it(`updates classList from ${form}, leaving other classes`, () => {
      createRoot(() => {
        const map = signal<Record<string, unknown> | undefined>({ a: true, 'b c': false });
        const el = apply(make('classList', () => map()), '<p class="own"></p>');
        expect(el.className).toBe('own a');
        map.set({ 'b c': true });
        expect(el.className).toBe('own b c');
        map.set(undefined);
        expect(el.className).toBe('own');
      });
    });

    it(`updates style from ${form}`, () => {
      createRoot(() => {
        const style = signal<unknown>(undefined);
        const el = apply(make('style', () => style()));
        expect(el.hasAttribute('style')).toBe(false);
        style.set({ color: 'red', '--gap': '1px' });
        expect(el.style.cssText).toBe('color: red; --gap: 1px;');
        style.set({ color: 'blue' });
        expect(el.style.cssText).toBe('color: blue;');
        style.set('top: 1px;');
        expect(el.style.cssText).toBe('top: 1px;');
      });
    });
  }

  it.each([['class', 'classList'], ['classList', 'class']])('keeps classList names when the class changes (%s first)', (...keys) => {
    createRoot(() => {
      const name = signal('a');
      const on = signal(true);
      const props: Props = {};
      for (const key of keys) Object.defineProperty(props, key, { enumerable: true, get: () => (key === 'class' ? name() : { on: on() }) });
      const el = apply(props);
      expect(el.className).toBe('a on');
      name.set('b');
      expect(el.className).toBe('b on');
      on.set(false);
      expect(el.className).toBe('b');
      name.set('c');
      expect(el.className).toBe('c');
    });
  });

  it('writes nothing when only another prop of the same source changes', () => {
    createRoot(() => {
      const source = signal<Props>({ class: 'a', style: 'top: 1px;', title: 'x' });
      const el = apply(mergeProps(() => source()));
      el.classList.add('outside');
      el.style.color = 'red';
      source.set({ class: 'a', style: 'top: 1px;', title: 'y' });
      expect(el.className).toBe('a outside');
      expect(el.style.color).toBe('red');
      source.set({ class: 'b', style: 'top: 1px;', title: 'y' });
      expect(el.className).toBe('b');
    });
  });

  it('follows accessors held in a classList and a style object', () => {
    createRoot(() => {
      const on = signal(false);
      const color = signal('red');
      const el = apply({ classList: { on: () => on() }, style: { color: () => color(), top: '1px' } });
      on.set(true);
      color.set('blue');
      expect(el.className).toBe('on');
      expect(el.style.cssText).toBe('color: blue; top: 1px;');
    });
  });
});

it('keeps the other class when one of the two leaves a spread, and takes it back', () => {
  createRoot(() => {
    const own = signal(true);
    const el = document.createElement('p');
    spread({ element: el, props: mergeProps({ class: 'given' } as Props, () => (own() ? { className: 'own' } : {})), skipChildren: true });
    expect(el.className).toBe('own');
    own.set(false);
    expect(el.className).toBe('given');
    own.set(true);
    expect(el.className).toBe('own');
  });
});

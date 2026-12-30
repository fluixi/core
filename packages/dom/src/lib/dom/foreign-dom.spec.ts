// @vitest-environment jsdom
/** A DOM the page did not come with: no global node classes, as undom-ng has under NativeScript. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, createSignal } from '@fluixi/reactive/signal';
import { insert } from './insert.js';
import { spread } from './props.js';
import { isDOMNode } from './utils.js';
import { isDomElement, isDomNode, isDomText } from './server/host.js';

const CLASSES = ['Node', 'Element', 'HTMLElement', 'Text', 'Comment', 'DocumentFragment'];

describe('nodes without global node classes', () => {
  beforeEach(() => {
    for (const name of CLASSES) vi.stubGlobal(name, undefined);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('tells elements, text and other nodes apart', () => {
    const element = document.createElement('p');
    const text = document.createTextNode('a');
    const comment = document.createComment('a');
    expect([element, text, comment].map(isDomNode)).toEqual([true, true, true]);
    expect([element, text, comment].map(isDomElement)).toEqual([true, false, false]);
    expect([element, text, comment].map(isDomText)).toEqual([false, true, false]);
    expect(isDOMNode(element)).toBe(true);
  });

  it('inserts and swaps elements, and rewrites text in place', () => {
    const parent = document.createElement('div');
    const [value, setValue] = createSignal<unknown>('one');
    createRoot(() => insert(parent, value));
    const text = parent.firstChild;
    setValue('two');
    expect(parent.textContent).toBe('two');
    expect(parent.firstChild).toBe(text);
    const element = document.createElement('b');
    setValue(element);
    expect([...parent.childNodes]).toEqual([element]);
  });

  it('spreads props onto an element', () => {
    const element = document.createElement('p');
    createRoot(() => spread({ element, props: { title: 'hi' } }));
    expect(element.getAttribute('title')).toBe('hi');
  });
});

describe('node checks in a browser', () => {
  it('refuses values that are not nodes', () => {
    for (const value of [null, undefined, 'a', 1, {}, [], () => 1, { nodeType: 'element' }]) {
      expect(isDomNode(value)).toBe(false);
      expect(isDomElement(value)).toBe(false);
      expect(isDomText(value)).toBe(false);
    }
  });

  it('knows a form whose control is named nodeType', () => {
    const form = document.createElement('form');
    form.innerHTML = '<input name="nodeType">';
    expect(isDomElement(form)).toBe(true);
    expect(isDomText(form)).toBe(false);
  });

  it('knows a node from another document realm', () => {
    const frame = document.body.appendChild(document.createElement('iframe'));
    const element = frame.contentDocument!.createElement('p');
    expect(isDomElement(element)).toBe(true);
    frame.remove();
  });
});

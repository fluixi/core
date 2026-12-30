// @vitest-environment jsdom
/** Text alone in its element is set through `textContent`; it has to behave as an inserted node. */
import { describe, expect, it } from 'vitest';
import { createRoot, signal } from '@fluixi/reactive/signal';
import { insert } from './insert.js';
import { template } from './template.js';

describe('a lone text', () => {
  it('updates in place and gives way to any other content', () => {
    createRoot(() => {
      const el = document.createElement('p');
      const value = signal<unknown>('a');
      insert(el, () => value() as never);
      const text = el.firstChild;
      value.set('b');
      expect(el.firstChild).toBe(text);
      expect(el.innerHTML).toBe('b');
      value.set(0);
      expect(el.innerHTML).toBe('0');
      value.set([document.createElement('i'), 'x']);
      expect(el.innerHTML).toBe('<i></i>x');
      value.set(null);
      expect(el.innerHTML).toBe('');
      value.set('c');
      value.set('');
      expect(el.innerHTML).toBe('');
      value.set('<b>');
      expect(el.innerHTML).toBe('&lt;b&gt;');
    });
  });

  it('leaves what the element already holds', () => {
    const el = document.createElement('p');
    el.append(document.createElement('i'));
    insert(el, 'a');
    insert(el, 'b');
    expect(el.innerHTML).toBe('<i></i>ab');
  });

  it('is inserted as a node where textContent does nothing', () => {
    const el = document.createElement('p');
    Object.defineProperty(el, 'textContent', { value: '', writable: true });
    insert(el, 'a');
    expect(el.innerHTML).toBe('a');
  });

  it('is made in the document of a copy not inserted yet', () => {
    const el = template('<p></p>', true)();
    insert(el, 'a');
    expect(el.firstChild!.ownerDocument).toBe(el.ownerDocument);
    document.body.append(el);
    expect(el.firstChild!.ownerDocument).toBe(document);
  });
});

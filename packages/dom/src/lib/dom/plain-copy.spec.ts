// @vitest-environment jsdom
/**
 * A plain template copy joins the page's document before a node of the page goes into it, so
 * that node is never moved out of the page and back.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { createRoot, signal } from '@fluixi/reactive/signal';
import { insert } from './insert.js';
import { template } from './template.js';

const log: string[] = [];

customElements.define(
  'x-adopted',
  class extends HTMLElement {
    connectedCallback() {
      log.push('connected');
    }
    adoptedCallback() {
      log.push('adopted');
    }
  },
);

const outer = template('<div><p></p></div>', true);
const inner = template('<b>x</b>', true);
const hole = (el: Node) => el.firstChild!;

beforeEach(() => {
  log.length = 0;
  document.body.textContent = '';
});

describe('a plain copy', () => {
  it('stays in the inert document while it only holds text and other plain copies', () => {
    const el = outer();
    insert(hole(el), ['a', inner()]);
    expect(el.ownerDocument).not.toBe(document);
    document.body.appendChild(el);
    expect(document.body.innerHTML).toBe('<div><p>a<b>x</b></p></div>');
    expect(hole(el).lastChild!.ownerDocument).toBe(document);
  });

  it.each([
    ['a node', (node: Node) => node],
    ['an array', (node: Node) => ['a', node]],
    ['a function', (node: Node) => () => node],
    ['a function returning an array', (node: Node) => () => [node, 'a']],
    ['an array holding a function', (node: Node) => ['a', () => node]],
  ])('moves to the page before %s goes in', (_, content) => {
    createRoot(() => {
      const el = outer();
      const node = document.createElement('x-adopted');
      insert(hole(el), content(node) as never);
      expect(node.ownerDocument).toBe(document);
      expect(el.ownerDocument).toBe(document);
      document.body.appendChild(el);
      expect(log).toEqual(['connected']);
    });
  });

  it('moves whole when the node goes into a copy nested in it', () => {
    const el = outer();
    const nested = inner();
    insert(hole(el), nested);
    insert(nested, document.createElement('x-adopted'));
    expect(el.ownerDocument).toBe(document);
    document.body.appendChild(el);
    expect(log).toEqual(['connected']);
  });

  it('moves when a node replaces text before insertion', () => {
    createRoot(() => {
      const el = outer();
      const content = signal<unknown>('a');
      insert(hole(el), () => content() as never);
      content.set(document.createElement('x-adopted'));
      document.body.appendChild(el);
      expect(log).toEqual(['connected']);
    });
  });

  it('leaves a document that has no window alone', () => {
    const other = new DOMParser().parseFromString('<p></p>', 'text/html');
    insert(other.querySelector('p')!, document.createElement('i'));
    expect(other.body.innerHTML).toBe('<p><i></i></p>');
  });
});

import { describe, expect, it } from 'vitest';
import { createRoot, createSignal } from '@fluixi/reactive/signal';
import { insert } from './insert.js';

const nodes = (...tags: string[]) => tags.map((tag) => document.createElement(tag));
const tags = (parent: Element) => [...parent.children].map((c) => c.localName).join(' ');

describe('clearing a slot that holds several nodes', () => {
  it('leaves the siblings around it', () => {
    createRoot(() => {
      const parent = document.createElement('div');
      const [before, after] = nodes('b', 'i');
      parent.append(before, after);
      const [list, setList] = createSignal<Element[]>(nodes('p', 'p', 'p'));
      insert(parent, list, after);
      expect(tags(parent)).toBe('b p p p i');
      setList([]);
      expect(tags(parent)).toBe('b i');
    });
  });

  it('leaves a node something else added to the parent, and one moved elsewhere', () => {
    createRoot(() => {
      const parent = document.createElement('div');
      const other = document.createElement('div');
      const rows = nodes('p', 'p', 'p');
      const [list, setList] = createSignal<Element[]>(rows);
      insert(parent, list);
      other.append(rows[1]);
      parent.append(...nodes('hr'));
      setList([]);
      expect(tags(parent)).toBe('hr');
      expect(tags(other)).toBe('p');
    });
  });

  it('fills again after being emptied whole', () => {
    createRoot(() => {
      const parent = document.createElement('div');
      const [list, setList] = createSignal<Element[]>(nodes('p', 'p'));
      insert(parent, list);
      setList([]);
      expect(parent.childNodes.length).toBe(0);
      setList(nodes('a', 'b'));
      expect(tags(parent)).toBe('a b');
    });
  });
});

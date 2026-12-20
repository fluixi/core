import { describe, expect, it } from 'vitest';
import { createRoot, createSignal } from '@fluixi/reactive/signal';
import { insert } from './insert.js';

/** An element as undom-ng reports it while detached: parentNode undefined, not null. */
function detached(text: string): HTMLElement {
  const el = document.createElement('span');
  el.textContent = text;
  const native = Object.getOwnPropertyDescriptor(Node.prototype, 'parentNode')!;
  Object.defineProperty(el, 'parentNode', { configurable: true, get: () => native.get!.call(el) ?? undefined });
  return el;
}

describe('insert with a DOM that reports a detached parent as undefined', () => {
  it('places a list of new nodes', () => {
    const parent = document.createElement('div');
    const [items, setItems] = createSignal<string[]>(['a']);
    createRoot(() => insert(parent, () => items().map(detached)));
    setItems(['a', 'b', 'c']);
    expect(parent.textContent).toBe('abc');
  });
});

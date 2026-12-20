import { describe, expect, it, vi } from 'vitest';
import { createRoot, createSignal } from '@fluixi/reactive/signal';
import { setDynamicClassList } from './props.js';

function element(classes = ''): HTMLElement {
  const el = document.createElement('div');
  if (classes) el.className = classes;
  return el;
}

describe('setDynamicClassList', () => {
  it('applies every key on the first run, removing a class the markup set when it is false', () => {
    const el = element('danger keep');
    createRoot(() => setDynamicClassList(el, () => ({ danger: false, active: true })));
    expect(el.className).toBe('keep active');
  });

  it('touches only the classes whose state changed', () => {
    const el = element();
    const [selected, setSelected] = createSignal(false);
    const [busy, setBusy] = createSignal(false);
    createRoot(() => setDynamicClassList(el, () => ({ danger: selected(), busy: busy(), row: true })));
    const toggle = vi.spyOn(el.classList, 'toggle');
    setSelected(true);
    expect(toggle).toHaveBeenCalledTimes(1);
    expect(toggle).toHaveBeenCalledWith('danger', true);
    setBusy(true);
    setBusy(false);
    expect(toggle).toHaveBeenCalledTimes(3);
    expect(el.className).toBe('row danger');
  });

  it('removes a class whose key left the map', () => {
    const el = element();
    const [name, setName] = createSignal('first');
    createRoot(() => setDynamicClassList(el, () => ({ [name()]: true })));
    setName('second');
    expect(el.className).toBe('second');
  });

  it('applies a map changed in place as a whole', () => {
    const el = element();
    const map: Record<string, boolean> = { on: false };
    const [tick, setTick] = createSignal(0);
    createRoot(() => setDynamicClassList(el, () => (tick(), map)));
    map.on = true;
    setTick(1);
    expect(el.className).toBe('on');
  });

  it('handles keys holding several names', () => {
    const el = element();
    const [on, setOn] = createSignal(true);
    createRoot(() => setDynamicClassList(el, () => ({ ' a  b ': on() })));
    expect(el.className).toBe('a b');
    setOn(false);
    expect(el.className).toBe('');
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { signal, memo } from '@fluixi/reactive/signal';
import { createComponent, createNativeElement, insert, render } from '../dom/index.js';
import { Show } from './show.js';
import { Switch, Match } from './switch.js';
import { For } from './for.js';

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  document.body.innerHTML = '';
});

const text = (read: () => unknown) => {
  const p = createNativeElement('p');
  insert(p, read as never);
  return p;
};
const mount = (build: () => unknown) => {
  const host = document.createElement('div');
  document.body.append(host);
  dispose = render((() => memo(build)) as never, host);
  return host;
};

describe('content whose branch closes with the write it reads', () => {
  const state = () => ({ tab: signal(1), user: signal<{ name: string } | null>({ name: 'Ada' }) });

  it('is not updated by Show', () => {
    const { tab, user } = state();
    const host = mount(() =>
      createComponent(Show as never, {
        get when() { return tab() > 0 && user(); },
        get children() { return text(() => user()!.name); },
      } as never),
    );
    tab.set(2);
    expect(() => user.set(null)).not.toThrow();
    expect(host.textContent).toBe('');
    user.set({ name: 'Grace' });
    expect(host.textContent).toBe('Grace');
  });

  it('is not updated by Switch', () => {
    const { tab, user } = state();
    const host = mount(() =>
      Switch({
        fallback: 'none',
        children: Match({
          when: (() => tab() > 0 && user()) as never,
          get children() { return text(() => user()!.name); },
        } as never),
      }),
    );
    tab.set(2);
    expect(() => user.set(null)).not.toThrow();
    expect(host.textContent).toBe('none');
  });

  it('is not updated by a removed For row', () => {
    const tab = signal(1);
    const rows = signal<Record<string, { name: string }>>({ a: { name: 'Ada' }, b: { name: 'Bo' } });
    const host = mount(() =>
      For({
        each: (() => (tab(), Object.keys(rows()))) as never,
        children: ((id: string) => text(() => rows()[id].name)) as never,
      }),
    );
    tab.set(2);
    expect(() => rows.set({ b: { name: 'Bo' } })).not.toThrow();
    expect(host.textContent).toBe('Bo');
  });
});

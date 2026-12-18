import { createElement as h, StrictMode, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { signal } from '@fluixi/reactive';
import { container, counts, Item, resetCounts, settle, shape } from '../test/fixtures.js';
import { toReact } from './to-react.js';
import { useSignal } from './use-signal.js';

const FxItem = toReact(Item);

describe('toReact', () => {
  beforeEach(resetCounts);

  it('places the nodes among their React siblings, with no element around them', async () => {
    const el = container();
    const root = createRoot(el);
    root.render(h('ul', null, h('li', null, 'a'), h(FxItem, { label: 'b' }), h('li', null, 'c')));
    await settle();
    expect(shape(el.firstChild!)).toBe('li template <!fx-mount> span button i <!/fx-mount> li');
    expect(el.querySelector('ul > span.fx')!.textContent).toBe('b');
    root.unmount();
  });

  it('updates the props in place, without mounting again', async () => {
    const el = container();
    const root = createRoot(el);
    let set!: (v: string) => void;
    function App() {
      const [label, setLabel] = useState('a');
      set = setLabel;
      return h(FxItem, { label });
    }
    root.render(h(App));
    await settle();
    const span = el.querySelector('span.fx')!;
    set('b');
    await settle();
    expect(span.textContent).toBe('b');
    expect(el.querySelector('span.fx')).toBe(span);
    expect(counts.mounts).toBe(1);
    root.unmount();
  });

  it('calls the latest React callback through a stable handler', async () => {
    const el = container();
    const root = createRoot(el);
    let shown = -1;
    function Counter() {
      const [n, setN] = useState(0);
      shown = n;
      return h(FxItem, { label: String(n), onPress: () => setN(n + 1) });
    }
    root.render(h(Counter));
    await settle();
    for (let i = 0; i < 3; i++) {
      el.querySelector<HTMLButtonElement>('.fx-press')!.click();
      await settle();
    }
    expect(shown).toBe(3);
    root.unmount();
  });

  it('keeps each range after its anchor through a keyed reorder', async () => {
    const el = container();
    const root = createRoot(el);
    let set!: (v: string[]) => void;
    function List() {
      const [keys, setKeys] = useState(['a', 'b', 'c']);
      set = setKeys;
      return h('div', null, keys.map((k) => h(FxItem, { key: k, label: k })));
    }
    root.render(h(List));
    await settle();
    set(['c', 'a', 'b']);
    await settle();
    const labels = [...el.querySelectorAll('span.fx')].map((s) => s.textContent).join();
    expect(labels).toBe('c,a,b');
    expect([...el.querySelectorAll('template')].every((t) => (t.nextSibling as Comment).data === 'fx-mount')).toBe(true);
    expect(counts.mounts).toBe(3);
    set(['b']);
    await settle();
    expect(counts.cleanups).toBe(2);
    root.unmount();
  });

  it('disposes the tree and leaves no nodes when React unmounts it', async () => {
    const el = container();
    const root = createRoot(el);
    root.render(h('p', null, h(FxItem, { label: 'a' })));
    await settle();
    root.unmount();
    expect(counts.cleanups).toBe(1);
    expect(el.innerHTML).toBe('');
  });

  it('keeps one live tree under StrictMode', async () => {
    const el = container();
    const root = createRoot(el);
    root.render(h(StrictMode, null, h('p', null, h(FxItem, { label: 'a' }))));
    await settle();
    expect(el.querySelectorAll('span.fx')).toHaveLength(1);
    expect(counts.mounts - counts.cleanups).toBe(1);
    root.unmount();
    expect(counts.mounts).toBe(counts.cleanups);
  });

  it('wraps the nodes in <fluixi-boundary> with container: boundary', async () => {
    const Boxed = toReact(Item, { container: 'boundary' });
    const el = container();
    const root = createRoot(el);
    root.render(h(Boxed, { label: 'a' }));
    await settle();
    const host = el.firstElementChild!;
    expect(host.localName).toBe('fluixi-boundary');
    expect(getComputedStyle(host).display).toBe('contents');
    expect(host.querySelector('span.fx')!.textContent).toBe('a');
    root.unmount();
  });

  it('hands React children to the component as a node it places', async () => {
    const el = container();
    const root = createRoot(el);
    let set!: (v: string) => void;
    function App() {
      const [text, setText] = useState('one');
      set = setText;
      return h(FxItem, { label: 'a' }, h('b', null, text));
    }
    root.render(h(App));
    await settle();
    expect(el.querySelector('i > fluixi-boundary[data-fx-slot] > b')!.textContent).toBe('one');
    set('two');
    await settle();
    expect(el.querySelector('i b')!.textContent).toBe('two');
    root.unmount();
  });

  it('runs a Fluixi handler before the React parent, and its stopPropagation holds', async () => {
    const el = container();
    const root = createRoot(el);
    const calls: string[] = [];
    let stop = false;
    root.render(
      h(
        'div',
        { onClick: () => calls.push('react') },
        h(FxItem, {
          onPress: (e: Event) => {
            calls.push('fluixi');
            if (stop) e.stopPropagation();
          },
        }),
      ),
    );
    await settle();
    const button = el.querySelector<HTMLButtonElement>('.fx-press')!;
    button.click();
    expect(calls).toEqual(['fluixi', 'react']);
    stop = true;
    calls.length = 0;
    button.click();
    expect(calls).toEqual(['fluixi']);
    root.unmount();
  });

  it('reads a Fluixi signal with useSignal and renders again when it changes', async () => {
    const count = signal(1);
    const el = container();
    const root = createRoot(el);
    function Show() {
      return h('output', null, useSignal(count));
    }
    root.render(h(Show));
    await settle();
    count.set(2);
    await settle();
    expect(el.textContent).toBe('2');
    root.unmount();
  });

  it('leaves nothing behind after 1000 mounts and unmounts', async () => {
    const el = container();
    const root = createRoot(el);
    function Toggle({ on }: { on: boolean }) {
      return h('section', null, on ? h(FxItem, { label: 'x' }) : null);
    }
    for (let i = 0; i < 1000; i++) {
      flushSync(() => root.render(h(Toggle, { on: i % 2 === 0 })));
    }
    root.render(h(Toggle, { on: false }));
    await settle();
    expect(counts.mounts).toBe(500);
    expect(counts.cleanups).toBe(500);
    expect(shape(el.querySelector('section')!)).toBe('');
    root.unmount();
  });
});

import { createElement as h, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { insert } from '@fluixi/dom';
import { onCleanup, signal } from '@fluixi/reactive';
import { captureWarnings, container, counts, fx, Item, renderFx, resetCounts, settle } from '../test/fixtures.js';
import { fromReact } from './from-react.js';
import { toReact } from './to-react.js';

const react = { mounts: 0, unmounts: 0 };

function Panel(props: { children?: ReactNode; title?: string }) {
  useEffect(() => {
    react.mounts++;
    return () => void react.unmounts++;
  }, []);
  return h('section', { title: props.title }, props.children);
}

describe('nested boundaries', () => {
  beforeEach(() => {
    resetCounts();
    react.mounts = react.unmounts = 0;
  });

  it('Fluixi > React > Fluixi: each tree owns its part, disposed once from the top', async () => {
    const FxItem = toReact(Item);
    function Middle(props: { title?: string }) {
      return h(Panel, { title: props.title }, h(FxItem, { label: 'inner' }));
    }
    const FxMiddle = fromReact(Middle);
    const title = signal('a');
    const warnings = captureWarnings();
    const { el, dispose } = renderFx(() => fx(FxMiddle, { get title() { return title(); } }));
    await settle();
    expect(el.querySelector('section span.fx')!.textContent).toBe('inner');
    title.set('b');
    await settle();
    expect(el.querySelector('section')!.title).toBe('b');
    expect(counts.mounts).toBe(1);
    expect(react.mounts).toBe(1);
    dispose();
    await settle();
    warnings.restore();
    expect(counts.cleanups).toBe(1);
    expect(react.unmounts).toBe(1);
    expect(el.innerHTML).toBe('');
    expect(warnings.messages).toEqual([]);
  });

  it('React > Fluixi > React: each tree owns its part, disposed once from the top', async () => {
    let inner = 0;
    const FxPanel = fromReact(Panel);
    function Bridge(props: { label?: string }) {
      onCleanup(() => inner++);
      const b = document.createElement('b');
      insert(b, () => props.label);
      return [b, fx(FxPanel, { title: 'deep' })];
    }
    const Outer = toReact(Bridge);
    const el = container();
    const root = createRoot(el);
    let set!: (v: string) => void;
    function App() {
      const [label, setLabel] = useState('a');
      set = setLabel;
      return h('main', null, h(Outer, { label }));
    }
    const warnings = captureWarnings();
    root.render(h(App));
    await settle();
    expect(el.querySelector('main section[title="deep"]')).not.toBeNull();
    set('b');
    await settle();
    expect(el.querySelector('main b')!.textContent).toBe('b');
    expect(react.mounts).toBe(1);
    root.unmount();
    await settle();
    warnings.restore();
    expect(inner).toBe(1);
    expect(react.unmounts).toBe(1);
    expect(el.innerHTML).toBe('');
    expect(warnings.messages).toEqual([]);
  });

  it('passes children through two boundaries', async () => {
    const FxItem = toReact(Item);
    function Middle(props: { children?: ReactNode }) {
      return h(FxItem, { label: 'mid' }, props.children);
    }
    const FxMiddle = fromReact(Middle);
    const text = signal('one');
    const { el, dispose } = renderFx(() =>
      fx(FxMiddle, {
        get children() {
          const u = document.createElement('u');
          insert(u, text);
          return u;
        },
      }),
    );
    await settle();
    expect(el.querySelector('i u')!.textContent).toBe('one');
    text.set('two');
    expect(el.querySelector('i u')!.textContent).toBe('two');
    dispose();
  });
});

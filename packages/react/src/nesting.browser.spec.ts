import { createContext, createElement as h, useContext, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary, insert } from '@fluixi/dom';
import { createContext as createFxContext, useContext as useFxContext } from '@fluixi/core';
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

describe('React context across Fluixi children', () => {
  const Tone = createContext<string | null>(null);
  function ToneProvider(props: { tone: string; children?: ReactNode }) {
    return h(Tone.Provider, { value: props.tone }, h('div', { className: 'theme' }, props.children));
  }
  function ToneLabel() {
    const tone = useContext(Tone);
    if (tone === null) throw new Error('ToneLabel must be used within ToneProvider');
    return h('em', null, tone);
  }

  it('React > Fluixi > React: the inner component reads the outer provider', async () => {
    const FxProvider = fromReact(ToneProvider);
    const FxLabel = fromReact(ToneLabel);
    const tone = signal('dark');
    const on = signal(true);
    const warnings = captureWarnings();
    const { el, dispose } = renderFx(() =>
      fx(FxProvider, {
        get tone() { return tone(); },
        get children() {
          const p = document.createElement('p');
          insert(p, () => (on() ? fx(FxLabel, {}) : null));
          return p;
        },
      }),
    );
    await settle();
    expect(el.querySelector('.theme p em')!.textContent).toBe('dark');
    tone.set('light');
    await settle();
    expect(el.querySelector('.theme p em')!.textContent).toBe('light');
    on.set(false);
    await settle();
    expect(el.querySelector('em')).toBeNull();
    on.set(true);
    await settle();
    expect(el.querySelector('.theme p em')!.textContent).toBe('light');
    dispose();
    await settle();
    warnings.restore();
    expect(el.innerHTML).toBe('');
    expect(warnings.messages).toEqual([]);
  });

  it('React app > Fluixi > React: the inner component reads the app provider', async () => {
    const FxLabel = fromReact(ToneLabel);
    const Bridge = toReact(() => {
      const b = document.createElement('b');
      insert(b, () => fx(FxLabel, {}));
      return b;
    });
    const el = container();
    const root = createRoot(el);
    const warnings = captureWarnings();
    root.render(h(Tone.Provider, { value: 'app' }, h('main', null, h(Bridge))));
    await settle();
    expect(el.querySelector('main b em')!.textContent).toBe('app');
    root.unmount();
    await settle();
    warnings.restore();
    expect(warnings.messages).toEqual([]);
  });

  it('an error in the inner component reaches its own Fluixi boundary', async () => {
    const FxProvider = fromReact(ToneProvider);
    function Broken(): ReactNode {
      throw new Error('broken');
    }
    const FxBroken = fromReact(Broken);
    const warnings = captureWarnings();
    const { el, dispose } = renderFx(() =>
      fx(FxProvider, {
        tone: 'dark',
        get children() {
          return fx(ErrorBoundary, {
            fallback: () => {
              const s = document.createElement('s');
              s.textContent = 'caught';
              return s;
            },
            get children() {
              return fx(FxBroken, {});
            },
          });
        },
      }),
    );
    await settle();
    warnings.restore();
    expect(el.querySelector('.theme s')!.textContent).toBe('caught');
    expect(el.querySelector('.theme')).not.toBeNull();
    dispose();
  });
});

describe('Fluixi context across React children', () => {
  it('a Fluixi component in the React children of another reads its context', async () => {
    const Group = createFxContext<string | undefined>(undefined, 'group');
    function FxGroupView(props: { name?: string; children?: unknown }) {
      const div = document.createElement('div');
      div.className = 'group';
      insert(div, () => Group.Provider({ value: props.name, get children() { return props.children; } }));
      return div;
    }
    function FxMemberView() {
      const name = useFxContext(Group);
      const b = document.createElement('b');
      b.textContent = name ?? 'none';
      return b;
    }
    const FxGroup = toReact(FxGroupView);
    const FxMember = toReact(FxMemberView);
    const el = container();
    const root = createRoot(el);
    const warnings = captureWarnings();
    root.render(h(FxGroup, { name: 'g' }, h('p', null, h(FxMember))));
    await settle();
    expect(el.querySelector('.group p b')!.textContent).toBe('g');
    root.unmount();
    await settle();
    warnings.restore();
    expect(warnings.messages).toEqual([]);
  });

  it('follows the children when the component shows them again under a new owner', async () => {
    const Group = createFxContext<string | undefined>(undefined, 'group');
    let mounts = 0;
    let cleanups = 0;
    function FxPanelView(props: { open?: boolean; children?: unknown }) {
      const div = document.createElement('div');
      div.className = 'panel';
      insert(div, () => (props.open ? Group.Provider({ value: 'shown', get children() { return props.children; } }) : null));
      return div;
    }
    function FxMemberView() {
      mounts++;
      onCleanup(() => cleanups++);
      const b = document.createElement('b');
      b.textContent = useFxContext(Group) ?? 'none';
      return b;
    }
    const FxPanel = toReact(FxPanelView);
    const FxMember = toReact(FxMemberView);
    const el = container();
    const root = createRoot(el);
    const render = (open: boolean) => root.render(h(FxPanel, { open }, h('p', null, h(FxMember))));
    render(false);
    await settle();
    expect(mounts).toBe(0);
    render(true);
    await settle();
    expect(el.querySelector('.panel p b')!.textContent).toBe('shown');
    expect(mounts).toBe(1);
    render(false);
    await settle();
    expect(el.querySelector('.panel p')).toBeNull();
    render(true);
    await settle();
    expect(el.querySelector('.panel p b')!.textContent).toBe('shown');
    expect(el.querySelectorAll('b')).toHaveLength(1);
    expect(mounts).toBe(2);
    expect(cleanups).toBe(1);
    root.unmount();
    await settle();
    expect(cleanups).toBe(2);
  });
});

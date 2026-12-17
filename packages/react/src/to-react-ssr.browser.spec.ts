import { createElement as h, useState } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { act } from 'react';
import { addDelegatedEventListener, createNativeElement, insert, setServerMode } from '@fluixi/dom';
import { installServerRenderer } from '@fluixi/dom/server';
import { signal } from '@fluixi/reactive';
import { captureWarnings, container, settle } from '../test/fixtures.js';
import { toReact } from './to-react.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
installServerRenderer();

const fluixi = { mounts: 0 };

/** A Fluixi counter, built as the compiler builds it on either side. */
function Counter(props: { label?: string; onPress?: (n: number) => void }) {
  fluixi.mounts++;
  const n = signal(0);
  const button = createNativeElement('button') as HTMLButtonElement;
  addDelegatedEventListener(button, 'click', () => {
    n.set(n() + 1);
    props.onPress?.(n());
  });
  insert(button, () => `${props.label}:${n()}`);
  return button;
}

/** A Fluixi box placing what it is given. */
function Box(props: { children?: unknown }) {
  fluixi.mounts++;
  const div = createNativeElement('div');
  insert(div, () => props.children);
  return div;
}

/** React's server render, in server mode as a Node process is. */
function serverRender(node: ReturnType<typeof h>): string {
  setServerMode(true);
  try {
    return renderToString(node);
  } finally {
    setServerMode(false);
  }
}

describe('toReact in a React server render', () => {
  beforeEach(() => {
    fluixi.mounts = 0;
  });

  it('sends the markup in a boundary and hydrates it in place', async () => {
    const FxCounter = toReact(Counter, { hydrate: 'load' });
    let presses = 0;
    let setLabel: (label: string) => void = () => {};
    function App() {
      const [label, set] = useState('a');
      setLabel = set;
      return h('section', null, h('p', null, 'react'), h(FxCounter, { label, onPress: () => presses++ }));
    }
    const html = serverRender(h(App));
    expect(html).toMatch(/<fluixi-boundary style="display:contents" data-fx-ssr="">.*a:0.*<\/fluixi-boundary>/);
    const el = container();
    el.innerHTML = html;
    const button = el.querySelector('button')!;
    fluixi.mounts = 0;
    const warnings = captureWarnings();
    const recoverable: unknown[] = [];
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(el, h(App), { onRecoverableError: (error) => void recoverable.push(error) });
    });
    await settle();
    warnings.restore();
    expect(recoverable).toEqual([]);
    expect(warnings.messages).toEqual([]);
    expect(fluixi.mounts).toBe(1);
    expect(el.querySelector('button')).toBe(button);
    expect(el.querySelector('fluixi-boundary')!.hasAttribute('data-fx-ssr')).toBe(false);
    button.click();
    expect(button.textContent).toBe('a:1');
    expect(presses).toBe(1);
    await act(async () => setLabel('b'));
    expect(el.querySelector('button')).toBe(button);
    expect(button.textContent).toBe('b:1');
    await act(async () => root.unmount());
    expect(el.innerHTML).toBe('');
  });

  it('hydrates when idle by default, and not at all once unmounted first', async () => {
    const FxCounter = toReact(Counter);
    const app = h('div', null, h(FxCounter, { label: 'a' }));
    const el = container();
    el.innerHTML = serverRender(app);
    fluixi.mounts = 0;
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(el, app);
    });
    expect(fluixi.mounts).toBe(0);
    await new Promise((resolve) => requestIdleCallback(() => setTimeout(resolve, 20)));
    expect(fluixi.mounts).toBe(1);
    await act(async () => root.unmount());

    const other = container();
    other.innerHTML = serverRender(app);
    fluixi.mounts = 0;
    await act(async () => {
      root = hydrateRoot(other, app);
    });
    await act(async () => root.unmount());
    await new Promise((resolve) => requestIdleCallback(() => setTimeout(resolve, 20)));
    expect(fluixi.mounts).toBe(0);
  });

  it('renders a component with React children on the client', async () => {
    const FxBox = toReact(Box, { hydrate: 'load' });
    const app = h(FxBox, null, h('b', null, 'child'));
    const html = serverRender(app);
    expect(html).not.toContain('data-fx-ssr');
    expect(html).not.toContain('child');
    const el = container();
    el.innerHTML = html;
    fluixi.mounts = 0;
    const recoverable: unknown[] = [];
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(el, app, { onRecoverableError: (error) => void recoverable.push(error) });
    });
    expect(recoverable).toEqual([]);
    expect(fluixi.mounts).toBe(1);
    expect(el.querySelector('fluixi-boundary > div > fluixi-boundary > b')!.textContent).toBe('child');
    await act(async () => root.unmount());
  });

  it('keeps a component rendered on the client after hydration in place', async () => {
    const FxCounter = toReact(Counter);
    let show: (on: boolean) => void = () => {};
    function App() {
      const [on, set] = useState(false);
      show = set;
      return h('ul', null, on ? h(FxCounter, { label: 'late' }) : null);
    }
    const el = container();
    el.innerHTML = serverRender(h(App));
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(el, h(App));
    });
    await act(async () => show(true));
    // Not from the server: placed among its siblings with no element, as on a client render.
    expect(el.querySelector('fluixi-boundary')).toBeNull();
    expect(el.querySelector('ul > button')!.textContent).toBe('late:0');
    await act(async () => root.unmount());
  });
});

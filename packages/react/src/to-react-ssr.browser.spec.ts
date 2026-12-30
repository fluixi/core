import { createContext, createElement as h, StrictMode, Suspense, useContext, useState } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToReadableStream, renderToString } from 'react-dom/server';
import { act } from 'react';
import { addDelegatedEventListener, createComponent as createFluixiComponent, createNativeElement, insert, setServerMode } from '@fluixi/dom';
import { createContext as createFluixiContext, useContext as useFluixiContext } from '@fluixi/core';
import { installServerRenderer } from '@fluixi/dom/server';
import { memo, signal } from '@fluixi/reactive';
import { captureWarnings, container, settle } from '../test/fixtures.js';
import { boundary, type Renderer } from '@fluixi/core/interop';
import { createServerHtmlSplicer, serverHtmlSpliceStream, spliceServerHtml } from './splice.js';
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

  it('runs a hydrated component handler before the React parent', async () => {
    const FxCounter = toReact(Counter);
    const calls: string[] = [];
    const app = h('div', { onClick: () => calls.push('react') }, h(FxCounter, { label: 'a', onPress: () => calls.push('fluixi') }));
    const el = container();
    el.innerHTML = serverRender(app);
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(el, app);
    });
    await settle();
    const anchor = el.querySelector('fluixi-boundary')!;
    const removed = vi.spyOn(anchor, 'removeEventListener');
    await act(async () => el.querySelector('button')!.click());
    expect(calls).toEqual(['fluixi', 'react']);
    await act(async () => root.unmount());
    expect(removed.mock.calls.map(([name]) => name)).toContain('click');
  });

  it('hydrates with the page by default', async () => {
    const FxCounter = toReact(Counter);
    const app = h('div', null, h(FxCounter, { label: 'a' }));
    const el = container();
    el.innerHTML = serverRender(app);
    fluixi.mounts = 0;
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(el, app);
    });
    expect(fluixi.mounts).toBe(1);
    await act(async () => root.unmount());
  });

  it('hydrates when idle with hydrate: idle, and not at all once unmounted first', async () => {
    const FxCounter = toReact(Counter, { hydrate: 'idle' });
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

  it('sends React children inside the Fluixi markup, with React context, and hydrates both', async () => {
    const FxBox = toReact(Box, { hydrate: 'load' });
    const FxCounter = toReact(Counter, { hydrate: 'load' });
    const Theme = createContext('none');
    function Child() {
      const theme = useContext(Theme);
      const [n, set] = useState(0);
      return h('button', { className: 'react', onClick: () => set(n + 1) }, `${theme}:${n}`);
    }
    const app = h(Theme.Provider, { value: 'dark' }, h('main', null, h(FxBox, null, h(Child), h(FxCounter, { label: 'inner' }))));
    const raw = serverRender(app);
    expect(raw).toContain('<template data-fx-open=');
    const html = spliceServerHtml(raw);
    expect(html).not.toContain('data-fx-open');
    expect(html).not.toContain('data-fx-close');
    // Read with no script: the React child and the inner Fluixi component sit inside Box's div.
    const page = document.createElement('div');
    page.innerHTML = html;
    expect(page.querySelector('fluixi-boundary > div > [data-fx-slot] > button.react')!.textContent).toBe('dark:0');
    expect(page.querySelector('[data-fx-slot] fluixi-boundary > button')!.textContent).toBe('inner:0');

    const el = container();
    el.innerHTML = html;
    const div = el.querySelector('fluixi-boundary > div')!;
    fluixi.mounts = 0;
    const warnings = captureWarnings();
    const recoverable: unknown[] = [];
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(el, app, { onRecoverableError: (error) => void recoverable.push(error) });
    });
    await settle();
    warnings.restore();
    expect(recoverable).toEqual([]);
    expect(warnings.messages).toEqual([]);
    expect(fluixi.mounts).toBe(2);
    expect(el.querySelector('fluixi-boundary > div')).toBe(div);
    expect(div.querySelectorAll('button.react')).toHaveLength(1);
    const react = div.querySelector<HTMLButtonElement>('button.react')!;
    await act(async () => react.click());
    expect(react.textContent).toBe('dark:1');
    const inner = [...div.querySelectorAll('button')].find((b) => !b.classList.contains('react'))!;
    inner.click();
    expect(inner.textContent).toBe('inner:1');
    expect(div.querySelectorAll('button')).toHaveLength(2);
    await act(async () => root.unmount());
    expect(el.innerHTML).toBe('');
  });

  it('leaves the children as the server sent them until the component hydrates', async () => {
    const FxBox = toReact(Box, { hydrate: 'idle' });
    const app = h('main', null, h(FxBox, null, h('b', null, 'child')));
    const el = container();
    el.innerHTML = spliceServerHtml(serverRender(app));
    const child = el.querySelector('b')!;
    fluixi.mounts = 0;
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(el, app);
    });
    expect(fluixi.mounts).toBe(0);
    expect(el.querySelector('b')).toBe(child);
    await new Promise((resolve) => requestIdleCallback(() => setTimeout(resolve, 20)));
    expect(fluixi.mounts).toBe(1);
    expect(el.querySelectorAll('b')).toHaveLength(1);
    expect(el.querySelector('fluixi-boundary > div > fluixi-boundary > b')!.textContent).toBe('child');
    await act(async () => root.unmount());
  });

  it('sends no children when the component does not place them, and renders them once it does', async () => {
    const open = signal(false);
    function Disclosure(props: { children?: unknown }) {
      fluixi.mounts++;
      const div = createNativeElement('div');
      insert(div, () => (open() ? props.children : 'closed'));
      return div;
    }
    const FxDisclosure = toReact(Disclosure, { hydrate: 'load' });
    const app = h(FxDisclosure, null, h('b', null, 'child'));
    const html = spliceServerHtml(serverRender(app));
    expect(html).toContain('closed');
    expect(html).not.toContain('child');
    const el = container();
    el.innerHTML = html;
    const recoverable: unknown[] = [];
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(el, app, { onRecoverableError: (error) => void recoverable.push(error) });
    });
    expect(recoverable).toEqual([]);
    await act(async () => open.set(true));
    expect(el.querySelector('div b')!.textContent).toBe('child');
    await act(async () => root.unmount());
  });

  it('splices a render that arrives in chunks the same as a whole one', () => {
    const FxBox = toReact(Box);
    const raw = serverRender(h('main', null, h(FxBox, null, h('i', null, 'a "quoted" <child> & more')), h(FxBox, null, 'two')));
    const whole = spliceServerHtml(raw);
    for (const size of [1, 3, 7, 64]) {
      const splicer = createServerHtmlSplicer();
      let out = '';
      for (let at = 0; at < raw.length; at += size) out += splicer.write(raw.slice(at, at + size));
      out += splicer.end();
      expect(out).toBe(whole);
    }
    expect(whole).toContain('a &quot;quoted&quot; &lt;child&gt; &amp; more');
    expect(whole.match(/data-fx-slot/g)).toHaveLength(2);
  });

  it('gives nested components with children their own slots', async () => {
    const Outer = toReact(Box, { hydrate: 'load' });
    const Inner = toReact(Box, { hydrate: 'load' });
    const app = h(Outer, null, h('i', null, 'one'), h(Inner, null, h('b', null, 'two')));
    const el = container();
    el.innerHTML = spliceServerHtml(serverRender(app));
    expect(el.querySelectorAll('[data-fx-slot]')).toHaveLength(2);
    fluixi.mounts = 0;
    const recoverable: unknown[] = [];
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(el, app, { onRecoverableError: (error) => void recoverable.push(error) });
    });
    await settle();
    expect(recoverable).toEqual([]);
    expect(fluixi.mounts).toBe(2);
    expect(el.querySelectorAll('i')).toHaveLength(1);
    expect(el.querySelectorAll('b')).toHaveLength(1);
    expect(el.querySelector('div i + fluixi-boundary div b, div i ~ * b')!.textContent).toBe('two');
    await act(async () => root.unmount());
    expect(el.innerHTML).toBe('');
  });

  it('splices a streamed render whose children suspend', async () => {
    let resolve!: () => void;
    const ready = new Promise<void>((r) => (resolve = r));
    let done = false;
    function Late() {
      if (!done) throw ready.then(() => void (done = true));
      return h('b', null, 'late');
    }
    const FxBox = toReact(Box);
    const app = h('main', null, h(FxBox, null, h(Suspense, { fallback: h('i', null, 'wait') }, h(Late))));
    setServerMode(true);
    let stream: ReadableStream<Uint8Array>;
    try {
      stream = await renderToReadableStream(app);
    } finally {
      setServerMode(false);
    }
    setTimeout(resolve, 10);
    const html = await new Response(stream.pipeThrough(serverHtmlSpliceStream())).text();
    expect(html).not.toContain('data-fx-open');
    const el = container();
    el.innerHTML = html;
    expect(el.querySelector('fluixi-boundary > div > [data-fx-slot]')).not.toBeNull();
    expect(html).toContain('late');
  });

  it('keeps hostile text in the Fluixi markup as text', () => {
    function Panel(props: { title: string; children?: unknown }) {
      const div = createNativeElement('div');
      const strong = createNativeElement('strong');
      insert(strong, () => props.title);
      insert(div, strong, null);
      insert(div, () => props.children, null);
      return div;
    }
    const FxPanel = toReact(Panel);
    const title = '"></template><img src=x onerror="window.__hit=1">&amp;';
    const el = container();
    el.innerHTML = spliceServerHtml(serverRender(h(FxPanel, { title }, h('b', null, 'child'))));
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('strong')!.textContent).toBe(title);
    expect(el.querySelector('[data-fx-slot] b')!.textContent).toBe('child');
  });

  it('renders a part inside its parent with the context of its parent, on the server and after hydration', async () => {
    const Tone = createFluixiContext('none');
    function Panel(props: { tone: string; children?: unknown }) {
      fluixi.mounts++;
      const section = createNativeElement('section');
      insert(section, () => createFluixiComponent(Tone.Provider, { get value() { return props.tone; }, get children() { return props.children; } }));
      return section;
    }
    function Part() {
      fluixi.mounts++;
      const tone = useFluixiContext(Tone);
      // A memo, as fluixi-ui parts make: it must compute in the server render too.
      const label = memo(() => `tone:${tone}`);
      const em = createNativeElement('em');
      insert(em, label);
      return em;
    }
    const FxPanel = toReact(Panel, { hydrate: 'load' });
    const FxPart = toReact(Part, { hydrate: 'load' });
    const app = h(FxPanel, { tone: 'warm' }, h(FxPart));
    const html = spliceServerHtml(serverRender(app));
    expect(html).toContain('tone:warm');
    const el = container();
    el.innerHTML = html;
    fluixi.mounts = 0;
    const recoverable: unknown[] = [];
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(el, app, { onRecoverableError: (error) => void recoverable.push(error) });
    });
    await settle();
    expect(recoverable).toEqual([]);
    expect(el.querySelectorAll('em')).toHaveLength(1);
    expect(el.querySelector('em')!.textContent).toBe('tone:warm');
    await act(async () => root.unmount());
  });

  it('lets a part read state its parent computes, on the server', () => {
    const Picked = createFluixiContext<() => string>(() => 'none');
    function Group(props: { value: string; children?: unknown }) {
      const picked = memo(() => props.value.toUpperCase());
      const ul = createNativeElement('ul');
      insert(ul, () => createFluixiComponent(Picked.Provider, { value: picked, get children() { return props.children; } }));
      return ul;
    }
    function Item(props: { value: string }) {
      const picked = useFluixiContext(Picked);
      const li = createNativeElement('li');
      insert(li, () => `${props.value}:${picked() === props.value.toUpperCase() ? 'on' : 'off'}`);
      return li;
    }
    const FxGroup = toReact(Group);
    const FxItem = toReact(Item);
    const html = spliceServerHtml(serverRender(h(FxGroup, { value: 'b' }, h(FxItem, { value: 'a' }), h(FxItem, { value: 'b' }))));
    expect(html).toContain('a:off');
    expect(html).toContain('b:on');
  });

  for (const hydrate of ['load', 'idle'] as const) {
    it(`leaves one copy of the server markup under StrictMode, which runs effects twice (${hydrate})`, async () => {
      const FxCounter = toReact(Counter, { hydrate });
      const FxBox = toReact(Box, { hydrate });
      const app = h(StrictMode, null, h('main', null, h(FxCounter, { label: 'a' }), h(FxBox, null, h('b', null, 'child'))));
      const el = container();
      el.innerHTML = spliceServerHtml(serverRender(app));
      let root!: ReturnType<typeof hydrateRoot>;
      await act(async () => {
        root = hydrateRoot(el, app);
      });
      await new Promise((resolve) => requestIdleCallback(() => setTimeout(resolve, 20)));
      await settle();
      expect(el.querySelectorAll('button')).toHaveLength(1);
      expect(el.querySelectorAll('b')).toHaveLength(1);
      const button = el.querySelector('button')!;
      button.click();
      expect(button.textContent).toBe('a:1');
      await act(async () => root.unmount());
    });
  }

  it('waits in a streamed render for a guest that renders on the server asynchronously', async () => {
    // A guest framework whose server render is async, as Vue's is.
    const slow: Renderer<string> = {
      name: 'slow',
      placement: 'element',
      mount: (target, text) => {
        const em = document.createElement('em');
        em.textContent = text;
        (target as Element).append(em);
        return { update: () => {}, unmount: () => em.remove() };
      },
      renderToString: async (text) => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        return `<em>${text}</em>`;
      },
    };
    const Guest = boundary(slow, 'from the guest');
    function Panel(props: { children?: unknown }) {
      const section = createNativeElement('section');
      insert(section, () => createFluixiComponent(Guest, {}), null);
      insert(section, () => props.children, null);
      return section;
    }
    const FxPanel = toReact(Panel);
    const app = h('main', null, h(FxPanel, null, h('b', null, 'react child')));
    setServerMode(true);
    let stream: ReadableStream<Uint8Array>;
    try {
      stream = await renderToReadableStream(app);
    } finally {
      setServerMode(false);
    }
    const html = await new Response(stream.pipeThrough(serverHtmlSpliceStream())).text();
    const el = container();
    el.innerHTML = html;
    expect(el.querySelector('section em')?.textContent).toBe('from the guest');
    expect(el.querySelector('section [data-fx-slot] b')?.textContent).toBe('react child');
  });

  it('says so when the server HTML was not spliced', async () => {
    const FxBox = toReact(Box, { hydrate: 'load' });
    const app = h(FxBox, null, h('b', null, 'child'));
    const el = container();
    el.innerHTML = serverRender(app);
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => void errors.push(args.join(' '));
    let root!: ReturnType<typeof hydrateRoot>;
    try {
      await act(async () => {
        root = hydrateRoot(el, app);
      });
    } finally {
      console.error = original;
    }
    expect(errors.some((e) => String(e).includes('spliceServerHtml'))).toBe(true);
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

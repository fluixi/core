import { createElement as h, useEffect, type ReactNode } from 'react';
import { addDelegatedEventListener, ErrorBoundary, insert } from '@fluixi/dom';
import { signal } from '@fluixi/reactive';
import { fx, renderFx, resetCounts, settle } from '../test/fixtures.js';
import { fromReact } from './from-react.js';

const react = { mounts: 0, unmounts: 0, renders: 0 };

function Card(props: { title?: string; onPick?: (v: string) => void; children?: ReactNode }) {
  react.renders++;
  useEffect(() => {
    react.mounts++;
    return () => void react.unmounts++;
  }, []);
  return h('article', null, h('h2', null, props.title), h('button', { onClick: () => props.onPick?.('picked') }), props.children);
}

const FxCard = fromReact(Card);

describe('fromReact', () => {
  beforeEach(() => {
    resetCounts();
    react.mounts = react.unmounts = react.renders = 0;
  });

  it('mounts in a <fluixi-boundary> that lays out as its children', async () => {
    const { el, dispose } = renderFx(() => fx(FxCard, { title: 'a' }));
    await settle();
    const host = el.firstElementChild!;
    expect(host.localName).toBe('fluixi-boundary');
    expect(getComputedStyle(host).display).toBe('contents');
    expect(host.querySelector('h2')!.textContent).toBe('a');
    dispose();
  });

  it('renders the same root again when a prop changes', async () => {
    const title = signal('a');
    const { el, dispose } = renderFx(() => fx(FxCard, { get title() { return title(); } }));
    await settle();
    const article = el.querySelector('article');
    title.set('b');
    await settle();
    expect(el.querySelector('h2')!.textContent).toBe('b');
    expect(el.querySelector('article')).toBe(article);
    expect(react.mounts).toBe(1);
    dispose();
  });

  it('lets React call back into Fluixi to write a signal', async () => {
    const picked = signal('');
    const { el, dispose } = renderFx(() => fx(FxCard, { onPick: (v: string) => picked.set(v) }));
    await settle();
    el.querySelector('button')!.click();
    expect(picked()).toBe('picked');
    dispose();
  });

  it('unmounts the React root once when Fluixi disposes it', async () => {
    const { el, dispose } = renderFx(() => fx(FxCard, {}));
    await settle();
    dispose();
    await settle();
    expect(react.unmounts).toBe(1);
    expect(el.innerHTML).toBe('');
  });

  it('places Fluixi children where React puts children, still reactive', async () => {
    const text = signal('one');
    const { el, dispose } = renderFx(() =>
      fx(FxCard, {
        get children() {
          const b = document.createElement('b');
          insert(b, text);
          return b;
        },
      }),
    );
    await settle();
    expect(el.querySelector('article > fluixi-boundary > b')!.textContent).toBe('one');
    expect(el.querySelector('article > template')).not.toBeNull();
    text.set('two');
    expect(el.querySelector('article b')!.textContent).toBe('two');
    dispose();
  });

  it('runs Fluixi handlers in children when the guest stops clicks around them', async () => {
    function Panel(props: { children?: ReactNode }) {
      return h('div', { onClick: (e: { stopPropagation(): void }) => e.stopPropagation() }, props.children);
    }
    const FxPanel = fromReact(Panel);
    let clicks = 0;
    const { el, dispose } = renderFx(() =>
      fx(FxPanel, {
        get children() {
          const button = document.createElement('button');
          addDelegatedEventListener(button, 'click', () => clicks++);
          return button;
        },
      }),
    );
    await settle();
    el.querySelector('div > fluixi-boundary > button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(clicks).toBe(1);
    dispose();
  });

  it('runs a Fluixi handler in children before the React handler around them, and can stop it', async () => {
    const order: string[] = [];
    function Panel(props: { children?: ReactNode }) {
      return h('div', { onClick: () => order.push('react') }, props.children);
    }
    const FxPanel = fromReact(Panel);
    const { el, dispose } = renderFx(() =>
      fx(FxPanel, {
        get children() {
          const button = document.createElement('button');
          addDelegatedEventListener(button, 'click', (e) => {
            order.push('fluixi');
            if (order.length > 2) e.stopPropagation();
          });
          return button;
        },
      }),
    );
    await settle();
    const button = el.querySelector('div > fluixi-boundary > button')!;
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(order).toEqual(['fluixi', 'react', 'fluixi']);
    dispose();
  });

  it('sends an error no React boundary caught to the Fluixi ErrorBoundary', async () => {
    function Broken(): never {
      throw new Error('broken');
    }
    const FxBroken = fromReact(Broken);
    const original = console.error;
    console.error = () => {};
    const { el, dispose } = renderFx(() =>
      fx(ErrorBoundary, {
        fallback: (error: Error) => `caught ${error.message}`,
        get children() {
          return fx(FxBroken, {});
        },
      }),
    );
    await settle();
    console.error = original;
    expect(el.textContent).toBe('caught broken');
    dispose();
  });

  it('leaves nothing behind after 1000 mounts and disposes', async () => {
    for (let round = 0; round < 10; round++) {
      const trees = Array.from({ length: 100 }, () => renderFx(() => fx(FxCard, {})));
      // React runs effects when it gets to them: disposed sooner, a tree never counts a mount.
      await vi.waitFor(() => expect(react.mounts).toBe((round + 1) * 100));
      for (const tree of trees) {
        tree.dispose();
        tree.el.remove();
      }
      await settle();
    }
    expect(react.mounts).toBe(1000);
    expect(react.unmounts).toBe(1000);
    expect(document.querySelectorAll('fluixi-boundary')).toHaveLength(0);
  });
});

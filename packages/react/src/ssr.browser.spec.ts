import { createContext, createElement as h, useContext, useEffect, useId, useState, type ReactNode } from 'react';
import { createNativeElement, hydrate, insert, isServer, render, TEXT_CHILDREN } from '@fluixi/dom';
import { signal } from '@fluixi/reactive';
import { renderToString, renderToStringAsync } from '@fluixi/dom/server';
import { captureWarnings, container, fx, settle } from '../test/fixtures.js';
import { deferred } from '@fluixi/core';
import { fromReact } from './from-react.js';
import { setupReactRoots } from './renderer.js';

const react = { mounts: 0 };

function Card(props: { title?: string; children?: ReactNode }) {
  const id = useId();
  const [n, setN] = useState(0);
  useEffect(() => void react.mounts++, []);
  return h('article', { 'aria-labelledby': id }, h('h2', { id }, props.title), h('button', { onClick: () => setN(n + 1) }, String(n)), props.children);
}

/** Server markup in a fresh container, as a page would arrive. */
async function page(app: () => unknown) {
  const html = await renderToStringAsync(app);
  const el = container();
  el.innerHTML = html;
  return { el, html };
}

describe('fromReact on the server', () => {
  beforeEach(() => {
    react.mounts = 0;
  });

  it('gives each top-level guest its own ids, on the server and after hydration', async () => {
    const FxCard = fromReact(Card);
    const app = () => [fx(FxCard, { title: 'a' }), fx(FxCard, { title: 'b' })];
    const { el } = await page(app);
    const ids = () => [...el.querySelectorAll('h2')].map((h2) => h2.id);
    const server = ids();
    expect(server[0]).not.toBe(server[1]);
    const warnings = captureWarnings();
    const dispose = hydrate(app, el);
    await settle();
    warnings.restore();
    expect(react.mounts).toBe(2);
    expect(ids()).toEqual(server);
    expect(warnings.messages).toEqual([]);
    dispose();
  });

  it('gives each guest rendered in the browser its own ids', async () => {
    const FxCard = fromReact(Card);
    const el = container();
    const dispose = render(() => [fx(FxCard, { title: 'a' }), fx(FxCard, { title: 'b' })], el);
    await settle();
    const ids = [...el.querySelectorAll('h2')].map((h2) => h2.id);
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe(ids[1]);
    dispose();
  });

  it('places the app wrapper around every top-level root, on the server and at hydration', async () => {
    const Theme = createContext('none');
    const Badge = () => h('em', null, useContext(Theme));
    setupReactRoots((props: { children?: ReactNode }) => h(Theme.Provider, { value: 'dark' }, props.children));
    try {
      const FxBadge = fromReact(Badge);
      const app = () => [fx(FxBadge, {}), fx(FxBadge, {})];
      const { el, html } = await page(app);
      expect(html.match(/<em>dark<\/em>/g)).toHaveLength(2);
      const badge = el.querySelector('em');
      const warnings = captureWarnings();
      const dispose = hydrate(app, el);
      await settle();
      warnings.restore();
      expect(el.querySelector('em')).toBe(badge);
      expect([...el.querySelectorAll('em')].map((em) => em.textContent)).toEqual(['dark', 'dark']);
      expect(warnings.messages).toEqual([]);
      dispose();
    } finally {
      setupReactRoots(undefined);
    }
  });

  it('sends the markup and hydrates it in place, keeping the server nodes', async () => {
    const FxCard = fromReact(Card);
    const { el, html } = await page(() => fx(FxCard, { title: 'a' }));
    expect(html).toContain('data-fx-ssr');
    expect(html).toContain('<h2');
    const article = el.querySelector('article')!;
    const warnings = captureWarnings();
    const dispose = hydrate(() => fx(FxCard, { title: 'a' }), el);
    await settle();
    warnings.restore();
    expect(react.mounts).toBe(1);
    expect(el.querySelector('article')).toBe(article);
    el.querySelector('button')!.click();
    await settle();
    expect(el.querySelector('button')!.textContent).toBe('1');
    expect(el.querySelector('fluixi-boundary')!.hasAttribute('style')).toBe(false);
    expect(getComputedStyle(el.querySelector('fluixi-boundary')!).display).toBe('contents');
    expect(warnings.messages).toEqual([]);
    dispose();
  });

  it('hydrates in place when a deferred component brings it after the page hydrated', async () => {
    const FxCard = fromReact(Card);
    const Late = deferred(() => Promise.resolve({ default: (props: { title: string }) => fx(FxCard, props) }), {
      strategy: { kind: 'interaction', events: ['pointerdown'] },
    });
    // A server loads the module before rendering, as start does for a page's chunks.
    await Late.preload();
    // Inside an element, with the hole's server nodes passed as a compiled template does.
    const app = () => {
      const main = createNativeElement('main');
      insert(main, fx(Late, { title: 'a' }), undefined, isServer() ? null : [...main.childNodes]);
      return main;
    };
    const { el } = await page(app);
    const article = el.querySelector('article')!;
    const warnings = captureWarnings();
    const dispose = hydrate(app, el);
    await settle();
    expect(react.mounts).toBe(0);
    article.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    await settle();
    await settle();
    warnings.restore();
    expect(react.mounts).toBe(1);
    expect(el.querySelector('article')).toBe(article);
    expect(el.querySelectorAll('article').length).toBe(1);
    el.querySelector('button')!.click();
    await settle();
    expect(el.querySelector('button')!.textContent).toBe('1');
    expect(warnings.messages).toEqual([]);
    dispose();
  });

  it('waits until a deferred boundary is visible, as load:visible compiles to', async () => {
    const FxCard = fromReact(Card);
    const Late = deferred(() => Promise.resolve({ default: (props: { title: string }) => fx(FxCard, props) }), {
      strategy: { kind: 'visible' },
    });
    await Late.preload();
    const app = () => {
      const main = createNativeElement('main');
      insert(main, fx(Late, { title: 'a' }), undefined, isServer() ? null : [...main.childNodes]);
      return main;
    };
    const { el } = await page(app);
    el.style.marginTop = '3000px';
    const dispose = hydrate(app, el);
    await settle();
    expect(react.mounts).toBe(0);
    el.querySelector('article')!.scrollIntoView();
    await settle();
    await settle();
    expect(react.mounts).toBe(1);
    dispose();
  });

  it('hydrates with the page', async () => {
    const FxCard = fromReact(Card);
    const { el } = await page(() => fx(FxCard, { title: 'a' }));
    const article = el.querySelector('article');
    const dispose = hydrate(() => fx(FxCard, { title: 'a' }), el);
    await settle();
    expect(react.mounts).toBe(1);
    expect(el.querySelector('article')).toBe(article);
    dispose();
  });

  it('renders text children on the server and keeps them current after hydration', async () => {
    const FxCard = fromReact(Card);
    const label = signal('Save');
    const app = () =>
      fx(FxCard, {
        [TEXT_CHILDREN]: true,
        title: 'a',
        get children() {
          return ['Click ', () => label(), 2];
        },
      });
    const { el, html } = await page(app);
    expect(html).toContain('data-fx-ssr');
    expect(html).toContain('Click Save2');
    const article = el.querySelector('article')!;
    const warnings = captureWarnings();
    const dispose = hydrate(app, el);
    await settle();
    warnings.restore();
    expect(el.querySelector('article')).toBe(article);
    expect(article.textContent).toContain('Click Save2');
    label.set('Send');
    await settle();
    expect(el.querySelector('article')).toBe(article);
    expect(article.textContent).toContain('Click Send2');
    expect(article.querySelector('fluixi-boundary')).toBeNull();
    expect(warnings.messages).toEqual([]);
    dispose();
  });

  it('renders marked children that turn out not to be text on the client, built once', async () => {
    const FxCard = fromReact(Card);
    let built = 0;
    const app = () =>
      fx(FxCard, {
        [TEXT_CHILDREN]: true,
        title: 'a',
        get children() {
          return () => (built++, document.createElement('b'));
        },
      });
    const { el, html } = await page(app);
    expect(html).not.toContain('data-fx-ssr');
    built = 0;
    const dispose = hydrate(app, el);
    await settle();
    expect(el.querySelectorAll('article fluixi-boundary > b')).toHaveLength(1);
    expect(built).toBe(1);
    dispose();
  });

  it('renders a boundary with children on the client only', async () => {
    const FxCard = fromReact(Card);
    const app = () =>
      fx(FxCard, {
        title: 'a',
        get children() {
          return document.createElement('b');
        },
      });
    const { el, html } = await page(app);
    expect(html).not.toContain('data-fx-ssr');
    expect(el.querySelector('article')).toBeNull();
    const dispose = hydrate(app, el);
    await settle();
    expect(el.querySelector('article > fluixi-boundary > b')).not.toBeNull();
    dispose();
  });

  it('renders on the client when the page was rendered without waiting', async () => {
    const FxCard = fromReact(Card);
    const html = renderToString(() => fx(FxCard, { title: 'a' }));
    expect(html).not.toContain('data-fx-ssr');
    const el = container();
    el.innerHTML = html;
    const dispose = hydrate(() => fx(FxCard, { title: 'a' }), el);
    await settle();
    expect(react.mounts).toBe(1);
    expect(el.querySelector('h2')!.textContent).toBe('a');
    dispose();
  });

  it('reports a failed server render and renders on the client', async () => {
    let server = true;
    function Fragile(props: { title?: string }) {
      if (server) throw new Error('no window');
      return h(Card, props);
    }
    const FxFragile = fromReact(Fragile);
    const warnings = captureWarnings();
    const { el, html } = await page(() => fx(FxFragile, { title: 'a' }));
    warnings.restore();
    expect(html).not.toContain('data-fx-ssr');
    expect(warnings.messages.join('\n')).toContain('react server render failed');
    server = false;
    const dispose = hydrate(() => fx(FxFragile, { title: 'a' }), el);
    await settle();
    expect(el.querySelector('h2')!.textContent).toBe('a');
    dispose();
  });
  it('builds children outside hydration, so the server nodes after the boundary are still adopted', async () => {
    const FxCard = fromReact(Card);
    // What the compiler emits for <p>{text}</p> as children, and a <footer> after the boundary.
    const app = () => [
      fx(FxCard, {
        title: 'a',
        get children() {
          const p = createNativeElement('p');
          insert(p, 'inside');
          return p;
        },
      }),
      (() => {
        const footer = createNativeElement('footer');
        insert(footer, 'after');
        return footer;
      })(),
    ];
    const { el } = await page(app);
    const footer = el.querySelector('footer')!;
    const warnings = captureWarnings();
    const dispose = hydrate(app, el);
    await settle();
    warnings.restore();
    expect(warnings.messages).toEqual([]);
    expect(el.querySelector('footer')).toBe(footer);
    expect(el.querySelector('fluixi-boundary > p')!.textContent).toBe('inside');
    dispose();
  });

});

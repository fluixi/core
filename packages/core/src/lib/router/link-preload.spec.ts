// @vitest-environment jsdom
/** A link loads its target route's code on intent, so the click finds it ready. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createComponent, createNativeElement, insert, render } from '@fluixi/dom';
import { createMemo, createRoot } from '@fluixi/reactive/signal';
import { ensureIntegration } from '../render/component.js';
import { Link, Router, createBrowserHistory, preloadRouteData, usePreloadRoute, type RoutePreloadArgs } from './index.js';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('route preload on intent', () => {
  let loads: string[];
  let dispose!: () => void;
  let preloadRoute!: (href: string) => void;
  let warmed: RoutePreloadArgs[];
  let release: () => void;

  const lazyPage = (name: string) =>
    Object.assign(() => createNativeElement('main'), {
      preload: () => (loads.push(name), Promise.resolve()),
    });

  beforeEach(() => {
    ensureIntegration();
    loads = [];
    warmed = [];
    history.replaceState(null, '', '/');
    const Home = () => {
      preloadRoute = usePreloadRoute();
      const nav = createNativeElement('nav');
      insert(nav, [
        createComponent(Link, { href: '/orders?page=2', class: 'orders', children: 'Orders' } as never),
        createComponent(Link, { href: '/settings', class: 'settings', preload: false, children: 'Settings' } as never),
        createComponent(Link, { href: '/clients/42?tab=deals', class: 'client', children: 'Client' } as never),
        createComponent(Link, { href: 'https://example.test/x', class: 'out', children: 'Out' } as never),
      ]);
      return nav;
    };
    const routes = [
      { path: '/', component: Home },
      { path: '/orders', component: lazyPage('orders') },
      { path: '/settings', component: lazyPage('settings') },
      { path: '/reports', component: lazyPage('reports') },
      {
        path: '/clients/:id',
        component: lazyPage('client'),
        meta: {
          routePreload: (args: RoutePreloadArgs) => {
            warmed.push(args);
            return new Promise<void>((resolve) => (release = resolve));
          },
        },
      },
    ];
    const container = document.createElement('div');
    document.body.append(container);
    dispose = createRoot((done) => {
      render(createMemo(() => createComponent(Router, { routes, history: createBrowserHistory() } as never)), container);
      return () => (done(), container.remove());
    });
  });
  afterEach(() => dispose());

  it('loads the route code when the pointer reaches the link, once per path', async () => {
    await tick();
    const orders = document.querySelector('a.orders')!;
    orders.dispatchEvent(new Event('pointerenter'));
    orders.dispatchEvent(new Event('focus'));
    orders.dispatchEvent(new Event('pointerenter'));
    expect(loads).toEqual(['orders']);
  });

  it('loads nothing for preload={false} or a link leaving the app', async () => {
    await tick();
    document.querySelector('a.settings')!.dispatchEvent(new Event('pointerenter'));
    document.querySelector('a.out')!.dispatchEvent(new Event('pointerenter'));
    expect(loads).toEqual([]);
  });

  it('lets code that navigates without a link preload a path', async () => {
    await tick();
    preloadRoute('/reports');
    expect(loads).toEqual(['reports']);
  });

  it('warms the target route data on intent, with its params and query', async () => {
    await tick();
    const client = document.querySelector('a.client')!;
    client.dispatchEvent(new Event('pointerenter'));
    await tick();
    expect(warmed).toEqual([{ params: { id: '42' }, location: { pathname: '/clients/42', search: '?tab=deals', query: { tab: 'deals' } } }]);
    // Still running: a second intent adds nothing.
    client.dispatchEvent(new Event('focus'));
    await tick();
    expect(warmed).toHaveLength(1);
    release();
    await tick();
    // Data goes stale, so a later intent warms again; a fresh cache entry makes it free.
    client.dispatchEvent(new Event('pointerenter'));
    await tick();
    expect(warmed).toHaveLength(2);
    release();
  });

  it('swallows a failing preload, and runs none for routes without one', async () => {
    const routes = [
      { path: '/a', meta: { routePreload: () => Promise.reject(new Error('offline')) } },
      { path: '/b', meta: { routePreload: () => { throw new Error('sync'); } } },
      { path: '/c' },
    ];
    await expect(preloadRouteData(routes as never, '/a')).resolves.toBeUndefined();
    await expect(preloadRouteData(routes as never, '/b')).resolves.toBeUndefined();
    expect(preloadRouteData(routes as never, '/c')).toBeUndefined();
    expect(preloadRouteData(routes as never, '/nowhere')).toBeUndefined();
  });

  it('warms the target of a plain anchor too, as a custom element draws it, once per entry', async () => {
    await tick();
    const host = document.createElement('fx-rail');
    const anchor = document.createElement('a');
    anchor.setAttribute('href', '/clients/7');
    const label = document.createElement('span');
    anchor.append(label);
    host.append(anchor);
    document.body.append(host);
    label.dispatchEvent(new Event('pointerover', { bubbles: true, composed: true }));
    anchor.dispatchEvent(new Event('pointerover', { bubbles: true, composed: true }));
    await tick();
    expect(loads).toContain('client');
    expect(warmed.map((args) => args.params['id'])).toEqual(['7']);
    release();
    // A link that opts out, or leaves the app, is left alone.
    const quiet = document.createElement('a');
    quiet.setAttribute('href', '/reports');
    quiet.dataset['preload'] = 'false';
    const away = document.createElement('a');
    away.setAttribute('href', '//example.test/x');
    host.append(quiet, away);
    quiet.dispatchEvent(new Event('pointerover', { bubbles: true, composed: true }));
    away.dispatchEvent(new Event('focusin', { bubbles: true, composed: true }));
    await tick();
    expect(loads).not.toContain('reports');
    host.remove();
  });
});

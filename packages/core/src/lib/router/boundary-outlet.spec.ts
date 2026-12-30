// @vitest-environment jsdom
/** A layout with an ErrorBoundary around its Outlet: a navigation loads the next page once and never blanks. */
import { describe, it, expect, beforeEach } from 'vitest';
import { createComponent, createNativeElement, ErrorBoundary, insert, render } from '@fluixi/dom';
import { createMemo, createRoot } from '@fluixi/reactive/signal';
import { ensureIntegration } from '../render/component.js';
import { Outlet, Router, createMemoryHistory, useNavigate, useRouteData } from './index.js';

beforeEach(() => ensureIntegration());

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('an ErrorBoundary around an Outlet', () => {
  it('keeps the page until the next has its data, loaded once', async () => {
    let go!: (to: string) => void;
    let loads = 0;
    let layouts = 0;
    const Layout = () => {
      layouts++;
      go = useNavigate();
      const main = createNativeElement('main');
      insert(main, createComponent(ErrorBoundary, {
        fallback: (e: Error) => `boundary: ${e.message}`,
        get children() { return createComponent(Outlet, {}); },
      } as never));
      return main;
    };
    const Report = () => {
      const data = useRouteData<string>();
      return () => `report ${data()}`;
    };
    const routes = [{
      path: '/', component: Layout, children: [
        { path: '/plain', component: () => 'plain' },
        { path: '/report', component: Report, data: () => (loads++, wait(40).then(() => 'ready')) },
        { path: '/fail', component: Report, data: () => (loads++, wait(40).then(() => { throw new Error('no data'); })) },
      ],
    }];
    const container = document.createElement('div');
    createRoot(() => render(createMemo(() => createComponent(Router, { routes, history: createMemoryHistory('/plain') } as never)), container));
    await wait(10);
    const visit = async (to: string) => {
      loads = 0;
      const seen = [container.textContent];
      go(to);
      for (let t = 0; t < 130; t += 5) {
        await wait(5);
        if (container.textContent !== seen.at(-1)) seen.push(container.textContent);
      }
      return { seen, loads };
    };
    expect(await visit('/report')).toEqual({ seen: ['plain', 'report ready'], loads: 1 });
    expect(await visit('/plain')).toEqual({ seen: ['report ready', 'plain'], loads: 0 });
    expect(await visit('/fail')).toEqual({ seen: ['plain', 'boundary: no data'], loads: 1 });
    expect(await visit('/plain')).toEqual({ seen: ['boundary: no data', 'plain'], loads: 0 });
    expect(layouts).toBe(1);
  });
});

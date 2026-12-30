// @vitest-environment jsdom
/** Attributes passed to <Link> as accessors follow their value, like on any element. */
import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@fluixi/dom';
import { createSignal } from '@fluixi/reactive/signal';
import { ensureIntegration } from '../render/component.js';
import { Link, Router, createMemoryHistory } from './index.js';

beforeEach(() => ensureIntegration());

describe('<Link> attributes', () => {
  it('follows accessor attributes and leaves event handlers alone', async () => {
    const [title, setTitle] = createSignal('Clients');
    const [current, setCurrent] = createSignal(true);
    const container = document.createElement('div');
    document.body.appendChild(container);
    let clicked = false;

    const Page = () =>
      Link({
        href: '/app/crm',
        title: () => title(),
        'aria-current': () => (current() ? 'page' : undefined),
        onFocus: () => (clicked = true),
        children: 'Clients',
      } as never);
    render(() => Router({ routes: [{ path: '/', component: Page }], history: createMemoryHistory('/') } as never), container);
    await Promise.resolve();

    const a = container.querySelector('a')!;
    expect(a.getAttribute('title')).toBe('Clients');
    expect(a.getAttribute('aria-current')).toBe('page');
    expect(a.hasAttribute('onFocus')).toBe(false);

    setTitle('Clientes');
    setCurrent(false);
    await Promise.resolve();
    expect(a.getAttribute('title')).toBe('Clientes');
    expect(a.hasAttribute('aria-current')).toBe(false);
    expect(clicked).toBe(false);
  });

  it('follows attributes compiled to getters', async () => {
    const [signedIn, setSignedIn] = createSignal(true);
    const container = document.createElement('div');
    const props = {
      href: '/account',
      'aria-expanded': false,
      get 'aria-label'() { return signedIn() ? 'My account' : 'Sign in'; },
      get 'aria-current'() { return signedIn() ? 'page' : undefined; },
    };
    render(() => Router({ routes: [{ path: '/', component: () => Link(props) }], history: createMemoryHistory('/') } as never), container);
    await Promise.resolve();

    const a = container.querySelector('a')!;
    expect(a.getAttribute('aria-label')).toBe('My account');
    expect(a.getAttribute('aria-current')).toBe('page');
    expect(a.getAttribute('aria-expanded')).toBe('false');

    setSignedIn(false);
    await Promise.resolve();
    expect(a.getAttribute('aria-label')).toBe('Sign in');
    expect(a.hasAttribute('aria-current')).toBe(false);
  });

  it('runs its event handlers, and a click one that cancels stops the navigation', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const history = createMemoryHistory('/');
    const events: string[] = [];
    let cancel = false;
    const Page = () =>
      Link({
        href: '/next',
        onClick: (event: MouseEvent) => {
          events.push(event.type);
          if (cancel) event.preventDefault();
        },
        onFocus: (event: FocusEvent) => events.push(event.type),
        children: 'Next',
      } as never);
    render(() => Router({ routes: [{ path: '/', component: Page }, { path: '/next', component: Page }], history } as never), container);
    await Promise.resolve();
    const press = () => container.querySelector('a')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    container.querySelector('a')!.dispatchEvent(new FocusEvent('focus'));
    cancel = true;
    press();
    expect(events).toEqual(['focus', 'click']);
    expect(history.get().pathname).toBe('/');

    cancel = false;
    press();
    expect(events).toEqual(['focus', 'click', 'click']);
    expect(history.get().pathname).toBe('/next');
  });

  it('leaves the click to the browser when no router is above it', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    render(() => Link({ href: '/organisations', children: 'Switch' } as never), container);

    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    container.querySelector('a')!.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
  });
});

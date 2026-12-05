// @vitest-environment jsdom
/**
 * What a binding on a custom element sets.
 *
 * `key in element` answers this for a plain element and for a custom one that has
 * already upgraded. It answers wrongly for a custom element that has not: the property
 * is absent, so the value went to an attribute, and anything other than a string arrived
 * as `[object Object]`. Upgrading later did not repair it, because nothing had assigned
 * the property.
 *
 * Registration order is not something a page controls. A chunk that defines the element
 * can land after the markup that uses it, so the binding has to work either way.
 */
import { describe, expect, it } from 'vitest';
import { createNativeElement } from './runtime.js';
import { spread } from './props.js';

let n = 0;
/** A fresh tag per test, since a registry entry cannot be removed. */
const tag = (): string => `ce-test-${++n}`;

/** Registers a class that keeps whatever it is given. */
function define(name: string): void {
  customElements.define(
    name,
    class extends HTMLElement {
      declare count: unknown;
      declare user: unknown;
    },
  );
}

describe('a custom element that is already defined', () => {
  it('takes the property, not the attribute', () => {
    const name = tag();
    define(name);
    const el = createNativeElement(name) as HTMLElement & { count?: unknown };

    spread({ element: el, props: { count: { n: 1 } } });

    expect(el.count).toEqual({ n: 1 });
    expect(el.getAttribute('count')).toBeNull();
  });
});

describe('a custom element that is not defined yet', () => {
  it('still takes the property, and keeps the value across the upgrade', () => {
    const name = tag();
    const el = createNativeElement(name) as HTMLElement & { user?: unknown };

    spread({ element: el, props: { user: { id: 7 } } });

    // The regression: this used to be undefined, with `[object Object]` on an attribute.
    expect(el.user).toEqual({ id: 7 });
    expect(el.getAttribute('user')).toBeNull();

    define(name);
    customElements.upgrade(el);
    expect(el.user).toEqual({ id: 7 });
  });

  it('keeps a number a number', () => {
    const el = createNativeElement(tag()) as HTMLElement & { count?: unknown };
    spread({ element: el, props: { count: 3 } });
    expect(el.count).toBe(3);
  });

  it('takes the compiler flag when it is given one', () => {
    const el = createNativeElement(tag()) as HTMLElement & { count?: unknown };
    spread({ element: el, props: { count: 3 }, isCustomElement: true });
    expect(el.count).toBe(3);
  });
});

describe('the global attributes stay attributes', () => {
  it.each(['id', 'class', 'slot', 'title', 'role'])('%s', (key) => {
    const el = createNativeElement(tag());
    spread({ element: el, props: { [key]: 'x' } });
    expect(el.getAttribute(key === 'class' ? 'class' : key)).toBe('x');
  });

  it('slot decides where the element lands, so it is never a property', () => {
    const el = createNativeElement(tag()) as HTMLElement & { slot: string };
    spread({ element: el, props: { slot: 'title' } });
    expect(el.getAttribute('slot')).toBe('title');
  });

  it('aria- and data- are attributes', () => {
    const el = createNativeElement(tag());
    spread({ element: el, props: { 'aria-label': 'Close', 'data-id': '4' } });
    expect(el.getAttribute('aria-label')).toBe('Close');
    expect(el.getAttribute('data-id')).toBe('4');
  });
});

describe('a plain element is unaffected', () => {
  it('unknown names stay attributes', () => {
    const el = createNativeElement('div') as HTMLElement & { foo?: unknown };
    spread({ element: el, props: { foo: 'bar' } });
    expect(el.getAttribute('foo')).toBe('bar');
    expect(el.foo).toBeUndefined();
  });

  it('known properties still go through the property', () => {
    const el = createNativeElement('input') as HTMLInputElement;
    spread({ element: el, props: { value: 'typed' } });
    expect(el.value).toBe('typed');
  });
});

describe('a custom element rendered on the server', () => {
  it('keeps primitive props as attributes, and leaves the rest for the client', async () => {
    const { renderToString } = await import('./server/render.js');
    const { createNativeElement: create } = await import('./runtime.js');
    const { spread: apply } = await import('./props.js');
    const user = { name: 'ada' };
    const html = renderToString(() => {
      const el = create('fx-server-counter');
      apply({ element: el, props: { step: 2, label: 'Clicks', open: true, hidden: false, user, count: () => 5 } });
      return el;
    });
    expect(html).toContain('step="2"');
    expect(html).toContain('label="Clicks"');
    expect(html).toContain('count="5"');
    expect(html).toMatch(/\sopen(=""|\s|>)/);
    expect(html).not.toContain('hidden');
    // An object has no attribute form: hydration assigns it as a property.
    expect(html).not.toContain('user');
    expect(html).not.toContain('[object Object]');
  });
});

describe('a function-valued property', () => {
  it('is assigned, not called, when the compiler lists the accessors', () => {
    const name = tag();
    define(name);
    const el = createNativeElement(name) as HTMLElement & { count?: unknown; user?: unknown };
    let calls = 0;
    const action = () => void calls++;

    spread({ element: el, props: { user: action, count: () => 3 }, isCustomElement: true, accessors: ['count'] });

    expect(el.user).toBe(action);
    expect(el.count).toBe(3);
    expect(calls).toBe(0);
  });

  it('is not called during a server render', async () => {
    const { renderToString } = await import('./server/render.js');
    const { createNativeElement: create } = await import('./runtime.js');
    const { spread: apply } = await import('./props.js');
    let calls = 0;
    const action = () => void calls++;
    const html = renderToString(() => {
      const el = create('fx-server-action');
      apply({ element: el, props: { action, step: () => 2 }, isCustomElement: true, accessors: ['step'] });
      return el;
    });
    expect(calls).toBe(0);
    expect(html).toContain('step="2"');
    expect(html).not.toContain(' action=');
  });
});

describe('a custom element whose prop goes back to null', () => {
  /** Keeps its prop behind an accessor on the instance, as @fluixi/web-components elements do. */
  function defineWithAccessor(name: string): void {
    customElements.define(
      name,
      class extends HTMLElement {
        #user: unknown = 'default';
        constructor() {
          super();
          Object.defineProperty(this, 'user', { get: () => this.#user, set: (value: unknown) => (this.#user = value), configurable: true, enumerable: true });
        }
      },
    );
  }

  it('assigns null and undefined through a dynamic binding, keeping the accessor', async () => {
    const { setProperty } = await import('./props.js');
    const name = tag();
    defineWithAccessor(name);
    const el = createNativeElement(name) as HTMLElement & { user?: unknown };
    setProperty(el, 'user', { id: 1 });
    setProperty(el, 'user', null);
    expect(el.user).toBeNull();
    setProperty(el, 'user', { id: 2 });
    expect(el.user).toEqual({ id: 2 });
    setProperty(el, 'user', undefined);
    expect(el.user).toBeUndefined();
    expect(Object.getOwnPropertyDescriptor(el, 'user')?.get).toBeTypeOf('function');
  });

  it('assigns null through a plain binding too', async () => {
    const { applyElementProp } = await import('./utils.js');
    const name = tag();
    defineWithAccessor(name);
    const el = createNativeElement(name) as HTMLElement & { user?: unknown };
    applyElementProp(el, 'user', { id: 1 });
    applyElementProp(el, 'user', null);
    expect(el.user).toBeNull();
  });
});

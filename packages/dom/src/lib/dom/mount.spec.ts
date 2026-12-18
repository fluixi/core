// @vitest-environment jsdom
/**
 * `mount` puts a tree inside an element another framework owns.
 *
 * `render` empties its container, so it cannot share one. And with delegation only at the
 * document, a handler in the tree ran after the host framework's listener at its root:
 * a parent's click handler fired first and `stopPropagation` in the tree could not stop it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createNativeElement, hydrate, renderToString } from '@fluixi/dom';
import { signal } from '@fluixi/reactive';
import { mount } from './runtime.js';
import { addDelegatedEventListener, delegateEvents } from './events.js';
import { insert } from './insert.js';

function button(label: string, onClick: (e: Event) => void): HTMLButtonElement {
  const el = document.createElement('button');
  el.textContent = label;
  addDelegatedEventListener(el, 'click', onClick);
  return el;
}

/** A host framework: owns `parent`, listens for clicks at its own root like React does. */
function host() {
  const root = document.createElement('div');
  const parent = document.createElement('ul');
  const first = document.createElement('li');
  const last = document.createElement('li');
  parent.append(first, last);
  root.append(parent);
  document.body.append(root);
  const log: string[] = [];
  root.addEventListener('click', () => log.push('host'));
  return { root, parent, first, last, log };
}

afterEach(() => { document.body.textContent = ''; });

describe('mount', () => {
  it('places the tree before `before` and leaves the host nodes alone', () => {
    const { parent, first, last } = host();
    mount(() => [document.createElement('span'), document.createElement('b')], { parent, before: last });
    expect([...parent.childNodes].map((n) => n.nodeName)).toEqual(['LI', '#comment', 'SPAN', 'B', '#comment', 'LI']);
    expect(parent.firstChild).toBe(first);
  });

  it('appends when `before` is left out', () => {
    const { parent } = host();
    mount(() => document.createElement('span'), { parent });
    expect(parent.lastChild?.previousSibling?.nodeName).toBe('SPAN');
  });

  it('updates in place', () => {
    const { parent, last } = host();
    const label = signal('a');
    mount(() => { const s = document.createElement('span'); insert(s, () => label()); return s; }, { parent, before: last });
    label.set('b');
    expect(parent.querySelector('span')?.textContent).toBe('b');
  });

  it('removes its span on dispose, once', () => {
    const { parent, last } = host();
    const dispose = mount(() => [document.createElement('span'), 'text'], { parent, before: last });
    dispose();
    dispose();
    expect([...parent.childNodes].map((n) => n.nodeName)).toEqual(['LI', 'LI']);
  });

  it('runs a handler before the host listener, once', () => {
    const { parent, log } = host();
    mount(() => button('x', () => log.push('fluixi')), { parent });
    parent.querySelector('button')!.click();
    expect(log).toEqual(['fluixi', 'host']);
  });

  it('lets stopPropagation in the tree stop the host listener', () => {
    const { parent, log } = host();
    mount(() => button('x', (e) => { log.push('fluixi'); e.stopPropagation(); }), { parent });
    parent.querySelector('button')!.click();
    expect(log).toEqual(['fluixi']);
  });

  it('runs a Fluixi handler above the host after the host, once', () => {
    // Fluixi > host > Fluixi: the outer handler sits on an ancestor of the host's root.
    const { root, parent, log } = host();
    const outer = document.createElement('section');
    addDelegatedEventListener(outer, 'click', () => log.push('outer'));
    root.replaceWith(outer);
    outer.append(root);
    mount(() => button('x', () => log.push('inner')), { parent });
    parent.querySelector('button')!.click();
    expect(log).toEqual(['inner', 'host', 'outer']);
  });

  it('keeps the parent listening until the last mount in it is gone', () => {
    const { parent, log } = host();
    const a = mount(() => button('a', () => log.push('a')), { parent });
    mount(() => button('b', () => log.push('b')), { parent });
    a();
    parent.querySelector('button')!.click();
    expect(log).toEqual(['b', 'host']);
  });

  it('delegates an event registered after the mount on the parent too', () => {
    const { root, parent, log } = host();
    root.addEventListener('dblclick', () => log.push('host'));
    mount(() => {
      const el = document.createElement('i');
      addDelegatedEventListener(el, 'dblclick', () => log.push('fluixi'));
      return el;
    }, { parent });
    delegateEvents(['dblclick']);
    parent.querySelector('i')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(log).toEqual(['fluixi', 'host']);
  });

  it('runs before a listener the host put on the parent itself, which stopPropagation stops', () => {
    // Vue listens on its own elements: the parent of the tree can carry one.
    const { parent, log } = host();
    parent.addEventListener('click', () => log.push('parent'));
    let stop = false;
    mount(() => button('x', (e) => { log.push('fluixi'); if (stop) e.stopPropagation(); }), { parent });
    const el = parent.querySelector('button')!;
    el.click();
    expect(log).toEqual(['fluixi', 'parent', 'host']);
    log.length = 0;
    stop = true;
    el.click();
    expect(log).toEqual(['fluixi']);
  });

  it('runs nested trees in bubble order, each handler once', () => {
    // Fluixi in host in Fluixi in host: the inner parent is a node of the outer tree's range.
    const { parent, log } = host();
    const inner = document.createElement('div');
    inner.addEventListener('click', () => log.push('inner host'));
    mount(() => {
      const box = document.createElement('p');
      addDelegatedEventListener(box, 'click', () => log.push('outer'));
      box.append(inner);
      return box;
    }, { parent });
    mount(() => button('x', () => log.push('inner')), { parent: inner });
    inner.querySelector('button')!.click();
    expect(log).toEqual(['inner', 'inner host', 'outer', 'host']);
  });

  it('drops a walk an earlier listener stopped before it reached the target', () => {
    const { parent, log } = host();
    mount(() => button('x', () => log.push('fluixi')), { parent });
    const el = parent.querySelector('button')!;
    const stop = (e: Event) => e.stopPropagation();
    el.addEventListener('click', stop, true);
    parent.addEventListener('click', stop, true);
    el.click();
    parent.removeEventListener('click', stop, true);
    el.removeEventListener('click', stop, true);
    el.click();
    expect(log).toEqual(['fluixi', 'host']);
  });
});

describe('mount during a hydration', () => {
  /** A page whose render mounts a tree into a guest element, as a parent reading its children does. */
  function Page(guest: Element | null) {
    const root = createNativeElement('div') as Element;
    if (guest) mount(() => createNativeElement('b'), { parent: guest });
    const p = createNativeElement('p') as Element;
    insert(p, 'server', null);
    insert(root, p, null);
    return root;
  }

  it('builds its own nodes and leaves the server markup to the hydration', () => {
    const container = document.createElement('main');
    container.innerHTML = renderToString(() => Page(null));
    document.body.append(container);
    const p = container.querySelector('p')!;
    const guest = document.createElement('section');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const dispose = hydrate(() => Page(guest), container);
      expect(warn).not.toHaveBeenCalled();
      expect(guest.querySelector('b')).not.toBeNull();
      expect(container.querySelector('p')).toBe(p);
      dispose();
    } finally {
      warn.mockRestore();
      container.remove();
    }
  });
});

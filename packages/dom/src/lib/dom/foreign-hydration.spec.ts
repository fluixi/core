// @vitest-environment jsdom
/**
 * A subtree another framework rendered on the server, inside a page Fluixi hydrates.
 *
 * The Fluixi component that hosts it creates the host element, marked foreign, and nothing in
 * it: the guest hydrates its own HTML later. Fluixi's hydration must adopt the host element, leave
 * what is inside it, and carry on with the next sibling. Without the mark, keys are positional,
 * so an inner Fluixi tree shaped like the outer one had its nodes claimed by the outer.
 */
import { describe, expect, it } from 'vitest';
import { signal } from '@fluixi/reactive';
import { createNativeElement, hydrate, insert, renderToString, spread } from '@fluixi/dom';
import { FOREIGN_ATTRIBUTE } from './hydration-state.js';

const FOREIGN = '<strong>guest</strong><em data-hk="9">kept</em>';

function App(label: () => string) {
  return (() => {
    const root = createNativeElement('div') as any;
    insert(root, (() => { const host = createNativeElement('fluixi-boundary') as any; spread({ element: host, props: { [FOREIGN_ATTRIBUTE]: '' } }); return host; })(), null);
    insert(root, (() => { const p = createNativeElement('p') as any; insert(p, () => label(), null); return p; })(), null);
    return root;
  })();
}

describe('hydrating around a foreign subtree', () => {
  it('adopts the host element, keeps its content and hydrates what follows', () => {
    const html = renderToString(() => App(() => 'a')).replace(/(<fluixi-boundary[^>]*>)(<\/fluixi-boundary>)/, `$1${FOREIGN}$2`);
    expect(html).toContain(FOREIGN);
    const container = document.createElement('main');
    container.innerHTML = html;
    document.body.append(container);
    const host = container.querySelector('fluixi-boundary')!;
    const p = container.querySelector('p')!;

    const label = signal('a');
    hydrate(() => App(() => label()), container);

    expect(container.querySelector('fluixi-boundary')).toBe(host);
    expect(host.innerHTML).toBe(FOREIGN);
    expect(container.querySelector('p')).toBe(p);
    label.set('b');
    expect(p.textContent).toBe('b');
    expect(container.querySelectorAll('p')).toHaveLength(1);
  });

  it('keeps keyed Fluixi HTML inside the host for the inner tree to hydrate later', () => {
    // Fluixi > guest > Fluixi: the guest's server HTML carries an inner Fluixi tree.
    const inner = renderToString(() => (() => { const b = createNativeElement('b') as any; insert(b, 'inner', null); return b; })());
    expect(inner).toMatch(/data-hk=/);
    const html = renderToString(() => App(() => 'a')).replace(/(<fluixi-boundary[^>]*>)(<\/fluixi-boundary>)/, `$1<section>${inner}</section>$2`);
    const container = document.createElement('main');
    container.innerHTML = html;
    document.body.append(container);
    const b = container.querySelector('b')!;

    hydrate(() => App(() => 'a'), container);

    expect(container.querySelector('fluixi-boundary b')).toBe(b);
  });

  it('does not take the inner tree for its own when both have the same shape', () => {
    const inner = renderToString(() => App(() => 'inner'));
    const html = renderToString(() => App(() => 'outer')).replace(/(<fluixi-boundary[^>]*>)(<\/fluixi-boundary>)/, `$1${inner}$2`);
    const container = document.createElement('main');
    container.innerHTML = html;
    document.body.append(container);
    const outerP = container.querySelector(':scope > div > p')!;
    const innerP = container.querySelector('fluixi-boundary p')!;
    const innerHtml = container.querySelector('fluixi-boundary')!.innerHTML;

    const label = signal('outer');
    hydrate(() => App(() => label()), container);
    label.set('changed');

    expect(outerP.textContent).toBe('changed');
    expect(innerP.textContent).toBe('inner');
    expect(container.querySelector('fluixi-boundary')!.innerHTML).toBe(innerHtml);
  });
});

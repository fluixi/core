// @vitest-environment jsdom
/**
 * Fluixi markup a host framework rendered on the server among its own nodes, with no element of
 * Fluixi's around it. Two such trees in one parent number their keys from the same root.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { signal } from '@fluixi/reactive';
import { addDelegatedEventListener, createNativeElement, hydrateRange, insert, renderToString } from '@fluixi/dom';

/** A label and a counter, two top-level nodes. */
function Counter(label: () => string) {
  const n = signal(0);
  const span = createNativeElement('span') as HTMLElement;
  insert(span, () => label(), null);
  const button = createNativeElement('button') as HTMLButtonElement;
  addDelegatedEventListener(button, 'click', () => n.set(n() + 1));
  insert(button, () => String(n()), null);
  return [span, button];
}

const range = (html: string) => `<template data-fx></template>${html}<!--fx]-->`;

function serverPage() {
  const parent = document.createElement('section');
  parent.innerHTML = `<p>host</p>${range(renderToString(() => Counter(() => 'a')))}<i>between</i>${range(renderToString(() => Counter(() => 'b')))}<p>after</p>`;
  document.body.append(parent);
  const starts = [...parent.querySelectorAll('template')];
  const ends = [...parent.childNodes].filter((node) => node.nodeType === 8 && (node as Comment).data === 'fx]');
  return { parent, ranges: starts.map((start, i) => ({ start, end: ends[i] })) };
}

afterEach(() => {
  document.body.textContent = '';
  vi.restoreAllMocks();
});

describe('hydrateRange', () => {
  it('adopts each range with its own keys and leaves the host nodes', () => {
    const { parent, ranges } = serverPage();
    expect(parent.innerHTML.match(/data-hk="([^"]+)"/g)!.length).toBe(4);
    const server = [...parent.querySelectorAll('span, button')];
    const before = parent.innerHTML;
    const warn = vi.spyOn(console, 'warn');
    const labels = [signal('a'), signal('b')];
    const disposers = ranges.map((r, i) => hydrateRange(() => Counter(() => labels[i]()), r));

    expect(warn).not.toHaveBeenCalled();
    expect([...parent.querySelectorAll('span, button')]).toEqual(server);
    expect(parent.innerHTML).toBe(before);
    const [, firstButton, , secondButton] = server as HTMLElement[];
    secondButton.click();
    secondButton.click();
    firstButton.click();
    expect(firstButton.textContent).toBe('1');
    expect(secondButton.textContent).toBe('2');
    labels[1].set('c');
    expect(server[2].textContent).toBe('c');
    expect(server[0].textContent).toBe('a');

    disposers[0]();
    expect(parent.querySelectorAll('span')).toHaveLength(1);
    expect(parent.textContent).toBe('hostbetweenc2after');
    expect(ranges[0].start.isConnected && ranges[0].end.isConnected).toBe(true);
    disposers[1]();
    expect(parent.textContent).toBe('hostbetweenafter');
  });

  it('builds what the server did not send before the end, and drops what the client does not build', () => {
    const parent = document.createElement('div');
    parent.innerHTML = `${range('<em data-hk="zz">stale</em>')}<p>host</p>`;
    document.body.append(parent);
    const start = parent.firstChild!;
    const end = [...parent.childNodes].find((node) => node.nodeType === 8)!;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const dispose = hydrateRange(() => Counter(() => 'x'), { start, end });
    expect(parent.querySelector('em')).toBeNull();
    expect(parent.innerHTML).toBe('<template data-fx=""></template><span>x</span><button>0</button><!--fx]--><p>host</p>');
    dispose();
  });

  it('refuses markers in two parents', () => {
    const a = document.createElement('div');
    const b = document.createElement('div');
    const start = a.appendChild(document.createComment('s'));
    const end = b.appendChild(document.createComment('e'));
    expect(() => hydrateRange(() => null, { start, end })).toThrow(/one parent/);
  });
});

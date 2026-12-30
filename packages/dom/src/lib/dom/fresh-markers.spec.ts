// @vitest-environment jsdom
/**
 * Hydratable output carries a marker pair per hole. Nodes the browser creates itself drop the
 * ones nothing needs; the walk the compiler emitted has to work on both.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { createRoot, signal } from '@fluixi/reactive/signal';
import { hydrate } from './hydration.js';
import { insert } from './insert.js';
import { holeContent, holeEnd, holeScope, templateNode } from './template.js';

const HOLE = '<!--fx--><!--fx/-->';

/** `<p>a{one}{two}b{three}</p>`, walked as the compiler emits it. */
function build(values: (() => unknown)[], plain = true): Element {
  const el = templateNode(`<p>a${HOLE}${HOLE}b${HOLE}</p>`, 'p', true, false, undefined, plain) as Element;
  const s1 = el.firstChild!.nextSibling!;
  const e1 = holeEnd(s1)!;
  const s2 = e1.nextSibling!;
  const e2 = holeEnd(s2)!;
  const s3 = e2.nextSibling!.nextSibling;
  const e3 = holeEnd(s3);
  const holes = [[s1, e1], [s2, e2], [s3, e3]] as const;
  holes.forEach(([start, end], i) => {
    insert(el, holeScope(start, () => values[i]) as never, end, holeContent(start, end));
  });
  return el;
}

const i = (text: string) => Object.assign(document.createElement('i'), { textContent: text });

beforeEach(() => {
  document.body.textContent = '';
});

describe('markers in nodes the browser creates', () => {
  it('leaves one only where a hole is followed by something', () => {
    createRoot(() => {
      const el = build([() => '1', () => '2', () => '3']);
      expect(el.innerHTML).toBe('a1<!--fx/-->2<!--fx/-->b3');
      expect(build([() => '4', () => '5', () => '6']).textContent).toBe('a45b6');
    });
  });

  it('keeps every closing one when the template is not plain, so appended nodes stay after the hole', () => {
    createRoot(() => {
      const last = signal<unknown>(null);
      const el = build([() => '1', () => '2', () => last()], false);
      expect(el.innerHTML).toBe('a1<!--fx/-->2<!--fx/-->b<!--fx/-->');
      el.append('!');
      last.set('3');
      expect(el.textContent).toBe('a12b3!');
    });
  });

  it('keeps holes in place through empty, text, node and list values', () => {
    createRoot(() => {
      const values = [signal<unknown>(null), signal<unknown>(null), signal<unknown>(null)];
      const el = build(values.map((value) => () => value()));
      const steps: [number, unknown, string][] = [
        [2, [i('x'), i('y')], 'abxy'],
        [0, '1', 'a1bxy'],
        [1, [i('p'), 'q'], 'a1pqbxy'],
        [2, 'z', 'a1pqbz'],
        [0, null, 'apqbz'],
        [1, null, 'abz'],
        [2, null, 'ab'],
        [1, i('m'), 'amb'],
        [2, i('n'), 'ambn'],
        [0, [i('k')], 'akmbn'],
      ];
      for (const [hole, value, text] of steps) {
        values[hole]!.set(value);
        expect(el.textContent).toBe(text);
      }
    });
  });

  it('hydrates against the full pairs, then creates without them', () => {
    const host = document.createElement('main');
    host.innerHTML = '<p>a<!--fx-->1<!--fx/--><!--fx-->2<!--fx/-->b<!--fx-->3<!--fx/--></p>';
    document.body.append(host);
    const server = host.firstChild as Element;
    const texts = [...server.childNodes];
    const last = signal<unknown>('3');
    hydrate(() => build([() => '1', () => '2', () => last()]), host);
    expect(host.firstChild).toBe(server);
    expect([...server.childNodes]).toEqual(texts);
    last.set(build([() => '4', () => '5', () => '6']));
    expect(server.textContent).toBe('a12ba45b6');
  });

  it('still reports a missing marker while hydrating', () => {
    const host = document.createElement('main');
    host.innerHTML = '<p>a</p>';
    document.body.append(host);
    let failure: unknown;
    try {
      hydrate(() => {
        const el = templateNode(`<p>a${HOLE}</p>`, 'p', true, false, undefined, true);
        try {
          holeEnd(el.firstChild!.nextSibling);
        } catch (error) {
          failure = error;
        }
        return el;
      }, host);
    } catch {
      // Only the marker error matters here.
    }
    expect(String(failure)).toContain('missing its closing marker');
  });
});

/** Edges kept from one run to the next. */
import { describe, expect, it } from 'vitest';
import { createEffect, createRoot, signal } from './index.js';
import { Links } from './graph/links.js';
import { Computed, State } from './graph/core.js';

describe('edges between runs', () => {
  it('holds a node once after the first one left', () => {
    const [a, b] = [{}, {}];
    const links = new Links(a).add(b);
    links.delete(a);
    links.add(b);
    expect(links.size).toBe(1);
    links.delete(b);
    expect(links.size).toBe(0);
  });

  it('drops a source the run no longer reads and keeps the others', () => {
    const [on, a, b] = [new State(true), new State(1), new State(2)];
    const sum = new Computed(() => (on.get() ? a.get() : b.get()));
    expect(sum.get()).toBe(1);
    on.set(false);
    expect(sum.get()).toBe(2);
    expect([on, a, b].map((s) => s.observers?.size ?? 0)).toEqual([1, 0, 1]);
    sum.dispose();
    expect([on, a, b].map((s) => s.observers?.size ?? 0)).toEqual([0, 0, 0]);
  });

  it('drops them from an effect that throws or stops itself', () => {
    const a = signal(0);
    let runs = 0;
    createRoot((dispose) => {
      createEffect(() => {
        runs++;
        if (a() === 1) dispose();
      });
      a.set(1);
      a.set(2);
      expect(runs).toBe(2);
    });
    let seen = 0;
    createRoot((dispose) => {
      createEffect(() => {
        seen++;
        if (a() === 3) throw new Error('once');
      });
      expect(() => a.set(3)).toThrow('once');
      a.set(4);
      expect(seen).toBe(3);
      dispose();
      a.set(5);
      expect(seen).toBe(3);
    });
  });
});

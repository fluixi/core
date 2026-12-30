import { describe, expect, it } from 'vitest';
import { Links } from './links.js';
import { Computed, State } from './core.js';

describe('Links', () => {
  it('holds what a Set would, through any run of adds and deletes', () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    const nodes = Array.from({ length: 5 }, (_, id) => ({ id }));
    const links = new Links<{ id: number }>();
    const set = new Set<{ id: number }>();
    const ids = (from: Iterable<{ id: number }>) => [...from].map((n) => n.id).sort();
    for (let i = 0; i < 5000; i++) {
      const node = nodes[random(5)];
      const action = random(20);
      if (action === 0) { links.clear(); set.clear(); }
      else if (action < 10) { links.add(node); set.add(node); }
      else expect(links.delete(node)).toBe(set.delete(node));
      expect(links.size).toBe(set.size);
      expect(ids(links)).toEqual(ids(set));
    }
  });

  it('works beside a node of an earlier copy, whose edges are a Set', () => {
    const earlier = new State(1);
    (earlier as unknown as { observers: unknown }).observers = new Set();
    const own = new State(10);
    const sum = new Computed(() => earlier.get() + own.get());
    expect(sum.get()).toBe(11);
    earlier.set(2);
    expect(sum.get()).toBe(12);
    sum.dispose();
    expect(earlier.observers?.size).toBe(0);
    expect(own.observers?.size).toBe(0);
  });
});

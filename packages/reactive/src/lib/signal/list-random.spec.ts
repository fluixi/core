/** Random lists, repeated keys included, against what a list must give. */
import { describe, expect, it } from 'vitest';
import { createRoot, onCleanup, signal } from './index.js';
import { keyArray, mapArray } from './list.js';

describe('rows across random changes', () => {
  it.each([true, false])('reuses, orders and disposes rows (keyed by function: %s)', (keyed) => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    createRoot((dispose) => {
      const live = new Set<object>();
      const list = signal<number[]>([]);
      const row = (item: any, index: () => number) => {
        const made = { item: () => (keyed ? item() : item), index };
        live.add(made);
        onCleanup(() => live.delete(made));
        return made;
      };
      const rows = keyed ? keyArray(list, (n) => n, row) : mapArray(list, row);
      let before: ReturnType<typeof rows> = rows();
      for (let n = 0; n < 400; n++) {
        const had = list();
        const next = random(5) ? [...had] : [];
        for (let k = random(4); k >= 0; k--) next.splice(random(next.length + 1), random(3), ...Array.from({ length: random(4) }, () => random(12)));
        list.set(next);
        const now = rows();
        expect(now.map((r) => r.item())).toEqual(next);
        expect(now.map((r) => r.index())).toEqual(next.map((_, i) => i));
        expect(new Set(now)).toEqual(live);
        expect(live.size).toBe(next.length);
        const count = (all: number[], key: number) => all.filter((x) => x === key).length;
        const reusable = [...new Set(next)].reduce((sum, key) => sum + Math.min(1, count(had, key)), 0);
        expect(now.filter((r) => before.includes(r)).length).toBeGreaterThanOrEqual(reusable);
        before = now;
      }
      dispose();
      expect(live.size).toBe(0);
    });
  });
});

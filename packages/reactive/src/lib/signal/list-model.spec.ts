import { describe, expect, it } from 'vitest';
import { createRoot, createSignal, onCleanup as onDispose } from './index.js';
import { mapArray } from './list.js';

describe('mapArray against a plain model', () => {
  it('keeps one live row per item, in order, with its index, through random edits', () => {
    let seed = 11;
    const random = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    const pool = Array.from({ length: 12 }, (_, id) => ({ id }));
    createRoot((dispose) => {
      const [list, setList] = createSignal<{ id: number }[]>([]);
      const live = new Set<object>();
      const rows = mapArray(list, (item, index) => {
        const row = { item, index };
        live.add(row);
        onDispose(() => live.delete(row));
        return row;
      });
      let before: { item: object }[] = [];
      for (let i = 0; i < 2000; i++) {
        // Repeats included: the same object may stand in a list twice.
        const next = Array.from({ length: random(9) }, () => pool[random(12)]);
        const kept = random(3) === 0 ? list().slice(0, random(list().length + 1)) : [];
        setList([...kept, ...next]);
        const now = rows();
        expect(now.map((row) => row.item)).toEqual(list());
        expect(now.map((row) => row.index())).toEqual(list().map((_, at) => at));
        expect(live.size).toBe(now.length);
        expect(new Set(now).size).toBe(now.length);
        for (const item of new Set(list())) {
          const had = before.filter((row) => row.item === item);
          if (had.length) expect(now.some((row) => had.includes(row))).toBe(true);
        }
        before = now;
      }
      dispose();
      expect(live.size).toBe(0);
    });
  });
});

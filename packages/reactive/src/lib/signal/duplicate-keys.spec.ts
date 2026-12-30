/** Two items with one key each hold a row, and each row ends with its item. */
import { describe, expect, it } from 'vitest';
import { createRoot, onCleanup, signal } from './index.js';
import { keyArray, mapArray } from './list.js';

describe('a list with repeated keys', () => {
  it.each([
    ['keyArray', (list: () => string[], row: () => unknown) => keyArray(list, (item) => item, row)],
    ['mapArray', (list: () => string[], row: () => unknown) => mapArray(list, row)],
  ])('%s disposes every row that left', (_name, map) => {
    createRoot((dispose) => {
      let live = 0;
      const list = signal(['a', 'a', 'b']);
      const rows = map(list, () => {
        live++;
        onCleanup(() => live--);
        return {};
      });
      const second = rows()[1];
      expect(live).toBe(3);
      list.set(['b', 'a']);
      expect(rows()).toHaveLength(2);
      expect(live).toBe(2);
      // The row already in that place, of the two that would do.
      expect(rows()[1]).toBe(second);
      list.set(['a', 'a']);
      expect(new Set(rows()).size).toBe(2);
      expect(live).toBe(2);
      dispose();
      expect(live).toBe(0);
    });
  });
});

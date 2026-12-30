/** A parent scope does not hold on to roots that were disposed before it. */
import { describe, expect, it } from 'vitest';
import { indexArray, keyArray, mapArray } from '../list.js';
import { createRenderEffect, createRoot, createSignal, getOwner, onCleanup } from './compat.js';

const rows = (count: number) => Array.from({ length: count }, () => ({ id: Math.random() }));

describe('roots disposed on their own', () => {
  it.each([
    ['mapArray', (list: () => { id: number }[]) => mapArray(list, (row) => row)],
    ['keyArray', (list: () => { id: number }[]) => keyArray(list, (row) => row.id, (row) => row())],
    ['indexArray', (list: () => { id: number }[]) => indexArray(list, (row) => row())],
  ])('are let go by a list that stays: %s', (_, map) => {
    createRoot((dispose) => {
      const [list, setList] = createSignal(rows(10));
      const mapped = map(list);
      createRenderEffect(() => void mapped());
      for (let i = 0; i < 100; i++) {
        setList([]);
        setList(rows(10));
      }
      expect(getOwner()!.owned!.length).toBeLessThanOrEqual(20);
      dispose();
    });
  });

  it('leaves the others to be disposed once each, newest first', () => {
    const log: number[] = [];
    createRoot((dispose) => {
      const stops = Array.from({ length: 8 }, (_, i) => createRoot((stop) => (onCleanup(() => log.push(i)), stop)));
      for (const i of [1, 6, 3, 0, 4]) stops[i]!();
      stops[1]!();
      dispose();
    });
    expect(log).toEqual([1, 6, 3, 0, 4, 7, 5, 2]);
  });

  it('allows a cleanup to dispose a sibling while the parent is torn down', () => {
    const log: string[] = [];
    createRoot((dispose) => {
      const stops = ['a', 'b', 'c'].map((name) => createRoot((stop) => (onCleanup(() => log.push(name)), stop)));
      createRoot(() => onCleanup(() => stops.forEach((stop) => stop())));
      dispose();
    });
    expect(log).toEqual(['a', 'b', 'c']);
  });
});

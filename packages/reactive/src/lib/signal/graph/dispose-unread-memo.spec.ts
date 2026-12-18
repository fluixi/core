import { describe, it, expect } from 'vitest';
import { State, hasSinks } from './core.js';
import { createRoot } from './runtime.js';
import { createMemo, createSignal } from './compat.js';

// A memo is lazy: it runs on its first read. Handed to code that reads it later (a guest
// framework's server render, after an await), it may be disposed before that read.
describe('a memo disposed before its first read', () => {
  it('still gives its value', () => {
    let read!: () => { a: number };
    createRoot((dispose) => {
      const [value] = createSignal({ a: 1 });
      read = createMemo(() => ({ ...value() }));
      dispose();
    });
    expect(read()).toEqual({ a: 1 });
  });

  it('works it out once and stays unlinked from its sources', () => {
    const source = new State(2);
    let runs = 0;
    let read!: () => number;
    createRoot((dispose) => {
      read = createMemo(() => {
        runs++;
        return source.get() * 10;
      });
      dispose();
    });
    expect(read()).toBe(20);
    expect(read()).toBe(20);
    expect(runs).toBe(1);
    expect(hasSinks(source)).toBe(false);
    source.set(3);
    expect(read()).toBe(20);
  });

  it('keeps the last value of a memo read before it went', () => {
    let read!: () => number;
    let set!: (n: number) => void;
    createRoot((dispose) => {
      const [n, setN] = createSignal(1);
      set = setN;
      read = createMemo(() => n() + 1);
      read();
      dispose();
    });
    set(5);
    expect(read()).toBe(2);
  });
});

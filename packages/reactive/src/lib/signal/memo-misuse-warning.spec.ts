/**
 * Memos do not dispose per run: control flow owns what it renders. A memo that runs again while
 * what its previous run created is still alive is reported once in development.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEffect, createMemo, createRoot, createSignal, onCleanup } from './index.js';

const MESSAGE = 'memos do not dispose per run';

afterEach(() => {
  vi.restoreAllMocks();
  delete (globalThis as { __DEV__?: boolean }).__DEV__;
});

const rerun = (body: () => unknown, options?: Parameters<typeof createMemo>[2]) => {
  const [n, setN] = createSignal(0);
  createRoot(() => {
    const memo = createMemo(() => {
      n();
      return body();
    }, undefined, options);
    createEffect(() => memo());
  });
  setN(1);
  setN(2);
};

describe('a memo that creates what outlives its run', () => {
  it('is reported once, naming the memo', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    rerun(() => onCleanup(() => {}), { name: 'panel' });
    const calls = warn.mock.calls.filter(([m]) => String(m).includes(MESSAGE));
    expect(calls).toHaveLength(1);
    expect(String(calls[0]![0])).toContain('"panel"');
  });

  it('is not reported for a pure memo, for control flow, or in production', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    rerun(() => 1);
    rerun(() => onCleanup(() => {}), { ownsBranches: true });
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    rerun(() => onCleanup(() => {}));
    expect(warn.mock.calls.filter(([m]) => String(m).includes(MESSAGE))).toHaveLength(0);
  });
});

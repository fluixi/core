// @vitest-environment jsdom
/**
 * An ErrorBoundary that shows its fallback disposes the children it replaced: their cleanups run
 * and their effects stop.
 */
import { describe, expect, it } from 'vitest';
import { createComponent, ErrorBoundary, render } from '@fluixi/dom';
import { createEffect, createSignal, onCleanup } from '@fluixi/reactive/signal';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('ErrorBoundary showing its fallback', () => {
  it('disposes the children it replaced', async () => {
    const [fail, setFail] = createSignal(false);
    const [count, setCount] = createSignal(0);
    let cleaned = 0;
    let created = 0;
    let effectRuns = 0;
    const Child = () => {
      created++;
      onCleanup(() => cleaned++);
      createEffect(() => {
        count();
        effectRuns++;
      });
      return () => {
        if (fail()) throw new Error('boom');
        return 'child';
      };
    };
    const host = document.createElement('div');
    render(() => createComponent(ErrorBoundary, { fallback: 'fallback', get children() { return createComponent(Child, {}); } }), host);
    await tick();
    expect(host.textContent).toBe('child');
    setFail(true);
    await tick();
    expect(host.textContent).toBe('fallback');
    // Every child it built is gone: the one shown, and the one built as the error arrived.
    expect(created).toBeGreaterThan(0);
    expect(cleaned).toBe(created);
    const before = effectRuns;
    setCount(1);
    await tick();
    expect(effectRuns).toBe(before);
  });
});

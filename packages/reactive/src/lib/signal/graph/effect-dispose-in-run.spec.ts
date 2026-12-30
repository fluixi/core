import { describe, expect, it } from 'vitest';
import { createRoot, createSignal } from './signal-next.js';
import { effect } from './runtime.js';

describe('an effect and its own disposal', () => {
  it('runs the cleanup returned by the run that disposed it', () => {
    const [on, setOn] = createSignal(false);
    const log: string[] = [];
    createRoot((dispose) => {
      effect(() => {
        if (on()) dispose();
        log.push(`run ${on()}`);
        return () => void log.push('cleanup');
      });
    });
    setOn(true);
    expect(log).toEqual(['run false', 'cleanup', 'run true', 'cleanup']);
    setOn(false);
    expect(log).toHaveLength(4);
  });

  it('stops from the disposer or the owner, cleaning up once', () => {
    const [n, setN] = createSignal(0);
    let cleaned = 0;
    let stop!: () => void;
    const disposeRoot = createRoot((dispose) => {
      stop = effect(() => (n(), () => void cleaned++));
      return dispose;
    });
    stop();
    disposeRoot();
    setN(1);
    expect(cleaned).toBe(1);
  });
});

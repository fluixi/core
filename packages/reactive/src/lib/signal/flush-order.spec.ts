import { afterEach, describe, expect, it } from 'vitest';
import { effect, memo, root, signal } from './api.js';
import { batch } from './graph/compat.js';

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  dispose = undefined;
});

const scope = (fn: () => void) =>
  root((end) => {
    dispose = end;
    fn();
  });

describe('flush order', () => {
  it('runs an effect before the effects it created', () => {
    const user = signal<{ name: string } | null>({ name: 'Ada' });
    const other = signal(0);
    const seen: unknown[] = [];
    scope(() => {
      const open = memo(() => (other(), !!user()));
      effect(() => {
        if (open()) effect(() => void seen.push(user()));
      });
    });
    // Reading `other` again moves `open` behind the inner effect among the readers of `user`.
    other.set(1);
    user.set(null);
    expect(seen).toEqual([{ name: 'Ada' }]);
  });

  it('settles every level, outermost first', () => {
    const user = signal<{ name: string } | null>({ name: 'Ada' });
    const other = signal(0);
    const log: string[] = [];
    scope(() => {
      const open = memo(() => (other(), !!user()));
      effect(() => {
        if (!open()) return;
        effect(() => {
          log.push(`middle ${user()!.name}`);
          effect(() => void log.push(`inner ${user()!.name}`));
        });
      });
    });
    other.set(1);
    expect(() => user.set(null)).not.toThrow();
    expect(log).toEqual(['middle Ada', 'inner Ada']);
  });

  it('still runs an inner effect when the outer one throws', () => {
    const value = signal(0);
    const gate = signal(0);
    const seen: number[] = [];
    scope(() => {
      const outer = memo(() => (gate(), value() > 1));
      effect(() => void seen.push(value()));
      effect(() => {
        if (outer()) throw new Error('outer');
      });
    });
    gate.set(1);
    expect(() => value.set(2)).toThrow('outer');
    expect(seen).toEqual([0, 2]);
  });

  it('runs each effect once per write', () => {
    const value = signal(0);
    let outer = 0;
    let inner = 0;
    scope(() => {
      effect(() => {
        value();
        outer++;
        effect(() => {
          value();
          inner++;
        });
      });
    });
    value.set(1);
    expect([outer, inner]).toEqual([2, 2]);
  });

  it('allows a write from the first run of an inner effect', () => {
    const value = signal(0);
    let runs = 0;
    scope(() => {
      effect(() => {
        runs++;
        effect(() => void value());
        effect(() => value.set(1));
      });
    });
    expect(runs).toBe(1);
  });
});

describe('a flush that does not settle', () => {
  const pingPong = () => {
    const on = signal(false);
    const a = signal(0);
    const b = signal(0);
    const other = signal(0);
    const seen: number[] = [];
    const next = memo(() => a() + 1);
    effect(() => {
      const value = next();
      if (on()) b.set(value + 1);
    });
    effect(() => {
      const value = b();
      if (on()) a.set(value + 1);
    });
    effect(() => void seen.push(other()));
    return { on, a, b, other, seen };
  };

  it('is reported once and leaves later writes working', () => {
    scope(() => {
      const { on, other, seen } = pingPong();
      expect(() => on.set(true)).toThrow('did not settle');
      expect(() => other.set(1)).not.toThrow();
      expect(seen).toEqual([0, 1]);
    });
  });

  it('keeps the effects of the loop alive once the loop is broken', () => {
    scope(() => {
      const { on, a, b } = pingPong();
      expect(() => on.set(true)).toThrow('did not settle');
      batch(() => {
        on.set(false);
        a.set(10);
        b.set(0);
      });
      const before = b();
      a.set(20);
      expect(b()).toBe(before);
      expect(() => on.set(true)).toThrow('did not settle');
    });
  });
});

describe('a cycle between memos', () => {
  it('is an error that names it', () => {
    scope(() => {
      const second: { read?: () => number } = {};
      const first = memo((): number => (second.read ? second.read() + 1 : 0));
      second.read = memo(() => first() + 1);
      expect(() => first()).toThrow('cannot read itself');
    });
  });

  it('formed by a later write is one too, and recovers', () => {
    scope(() => {
      const on = signal(false);
      const second: { read?: () => number } = {};
      const first = memo((): number => (on() ? second.read!() + 1 : 0));
      second.read = memo(() => first() + 1);
      expect(second.read()).toBe(1);
      on.set(true);
      expect(() => second.read!()).toThrow('cannot read itself');
      on.set(false);
      expect(second.read()).toBe(1);
    });
  });
});

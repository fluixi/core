import { describe, expect, it } from 'vitest';
import { createRoot, effect } from '@fluixi/reactive';
import { propsBridge } from './index.js';

describe('propsBridge', () => {
  it('updates only what read the key that changed', () => {
    const bridge = propsBridge<{ a?: number; b?: number }>();
    bridge.write({ a: 1, b: 1 });
    const runs = { a: 0, b: 0 };
    createRoot(() => {
      effect(() => void (bridge.props.a, runs.a++));
      effect(() => void (bridge.props.b, runs.b++));
    });
    bridge.write({ a: 2, b: 1 });
    expect(runs).toEqual({ a: 2, b: 1 });
  });

  it('keeps the getter of a dropped key and reads undefined', () => {
    const bridge = propsBridge<{ a?: number }>();
    bridge.write({ a: 1 });
    const seen: unknown[] = [];
    createRoot(() => effect(() => void seen.push(bridge.props.a)));
    bridge.write({});
    bridge.write({ a: 3 });
    expect(seen).toEqual([1, undefined, 3]);
  });

  it('passes one stable function that calls the latest one', () => {
    const bridge = propsBridge<{ on?: (v: number) => number }>();
    bridge.write({ on: (v: number) => v + 1 });
    const first = bridge.props.on!;
    bridge.write({ on: (v: number) => v + 10 });
    expect(bridge.props.on).toBe(first);
    expect(first(1)).toBe(11);
  });

  it('passes a value that replaces a function as the value', () => {
    const bridge = propsBridge<{ on?: unknown }>();
    bridge.write({ on: () => 1 });
    bridge.write({ on: 'text' });
    expect(bridge.props.on).toBe('text');
  });

  it('passes objects as they are', () => {
    const bridge = propsBridge<{ rows?: object }>();
    const rows = [{ id: 1 }];
    bridge.write({ rows });
    expect(bridge.props.rows).toBe(rows);
  });
});

import { isSignal, type Accessor } from '@fluixi/reactive/signal';
import type { DirectiveChildren } from '../element/attributes.js';
import type { ComponentChild } from '../shared/types.js';

/**
 * The children of `Show` and `Match`: anything a component may be given, or a function that
 * receives the checked value. Functions are kept out of the first part so the function child's
 * parameter is typed from `when`; one passed on from `props.children` still fits the second,
 * which takes no further arguments.
 */
export type ValueChildren<V> =
  | Exclude<DirectiveChildren, (...args: never[]) => unknown>
  | ((value: V, ...rest: never[]) => ComponentChild);

export function normalizeAccessor<T>(value: T | Accessor<T>): Accessor<T> {
  return typeof value === 'function'
    ? (value as Accessor<T>)
    : (() => value as T) as Accessor<T>;
}

/**
 * Resolve a control-flow reactive prop to an accessor, whatever shape the caller passed:
 * a value, a called accessor (via the prop getter), or a bare accessor/arrow. `read` is a
 * thunk that reads the prop, e.g. `() => props.each`.
 *
 * The compiler emits control-flow value props (each/when/component/mount) as getters, so
 * `read()` re-runs the caller's expression INSIDE the tracking scope where the returned
 * accessor is invoked, this is what makes `each={items()}` reactive. If the read value is
 * itself a function (the `each={items}` accessor form), it is called once. This unwraps at
 * most one level, so `each={() => items()}` doesn't double-call.
 */
export function resolveReactiveProp<T>(read: () => T | (() => T)): Accessor<T> {
  return () => {
    const value = read();
    return typeof value === 'function' ? (value as () => T)() : value;
  };
}

/**
 * Whether content changes on its own: a signal or memo, or a function a component returned, which
 * carries its `$name`. `Show` and `Match` hand it on, so `insert` keeps reading it. Called by them
 * it would be read once.
 */
export function isLive(children: unknown): boolean {
  return isSignal(children) || (typeof children === 'function' && '$name' in children);
}

/** Type-safe truthiness check */
export function isTruthy<T>(
  value: T | undefined | null | false
): value is NonNullable<T> {
  return value !== null && value !== undefined && value !== false;
}


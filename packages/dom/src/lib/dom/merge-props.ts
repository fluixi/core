/**
 * Merge several (possibly reactive) prop sources into one, last-source-wins, but a later
 * source's `undefined` does not clobber an earlier defined value; it falls through to it. This
 * is what makes `mergeProps(defaults, props)` work, and why the compiler can emit
 * `mergeProps(...spreads, baseProps)` for JSX spreads (`<div {...a} {...b} />`) without a missing
 * `b.x` wiping `a.x`.
 *
 * Like Solid's mergeProps (and `splitProps` above), the result is a Proxy that resolves each key
 * LAZILY off the sources: getter/signal-backed props stay live (re-read on every access, not
 * snapshotted), and the key set is the union across all sources (so dynamic prop objects work).
 */
export function mergeProps<T extends object>(...sources: (Partial<T> | (() => Partial<T>))[]): T {
  // A function source is called on each read: a spread computed from signals (`{...attrs()}`)
  // is then read where the prop is applied, inside its binding, not where the element is made.
  const at = (source: unknown): any => (typeof source === 'function' ? (source as () => unknown)() : source);
  // Last defined (non-undefined) value wins; scan sources from the end so a later `undefined`
  // falls through to an earlier source. Reads `source[key]` live each call, no snapshot, and
  // once: a `children` getter builds its nodes when read, so a second read built them twice.
  const resolve = (key: string | symbol): any => {
    for (let i = sources.length - 1; i >= 0; i--) {
      const s = at(sources[i]);
      if (!s || !(key in s)) continue;
      const value = s[key];
      if (value !== undefined) return value;
    }
    return undefined;
  };
  const hasKey = (key: string | symbol): boolean => {
    for (const source of sources) {
      const s = at(source);
      if (s && key in s) return true;
    }
    return false;
  };

  return new Proxy({} as any, {
    get: (_, key) => resolve(key),
    has: (_, key) => hasKey(key),
    ownKeys: () => {
      const keys = new Set<string | symbol>();
      for (const source of sources) {
        const s = at(source);
        if (s) for (const k of Reflect.ownKeys(s as object)) keys.add(k);
      }
      return [...keys];
    },
    getOwnPropertyDescriptor: (_, key) =>
      hasKey(key)
        ? { enumerable: true, configurable: true, get: () => resolve(key) }
        : undefined,
  }) as T;
}

type SplitArgs<T, K extends (keyof T)[][]> = {
  [P in keyof K]: Pick<T, Extract<K[P][number], keyof T>>;
};

/**
 * Split a (possibly reactive) props object into groups of keys plus a `rest`,
 * preserving reactivity, each returned object is a Proxy whose `get` forwards
 * to the original `props`, so a getter/signal-backed prop stays live.
 *
 *   const [local, rest] = splitProps(props, ['class', 'id']);
 *   //   local.class tracks props.class; rest has everything else.
 *
 * Mirrors Solid's splitProps. Descriptors are exposed as accessors (not eager
 * values) so spreading a group stays reactive, and forced `configurable` avoids
 * Proxy invariant errors when `props` has non-configurable descriptors.
 */
export function splitProps<T extends object, K extends (keyof T)[][]>(
  props: T,
  ...keys: K
): [...SplitArgs<T, K>, Omit<T, K[number][number]>] {
  const taken = new Set<string | symbol>();
  for (const group of keys) for (const k of group) taken.add(k as string | symbol);

  const descriptor = (p: string | symbol): PropertyDescriptor => ({
    enumerable: true,
    configurable: true,
    get: () => (props as any)[p],
  });

  const groups = keys.map((group) => {
    const keySet = new Set<string | symbol>(group as (string | symbol)[]);
    return new Proxy({} as any, {
      get: (_, p) => (keySet.has(p) ? (props as any)[p] : undefined),
      has: (_, p) => keySet.has(p) && p in (props as any),
      ownKeys: () => Array.from(keySet).filter((k) => k in (props as any)),
      getOwnPropertyDescriptor: (_, p) =>
        keySet.has(p) && p in (props as any) ? descriptor(p) : undefined,
    });
  });

  const rest = new Proxy({} as any, {
    get: (_, p) => (taken.has(p) ? undefined : (props as any)[p]),
    has: (_, p) => !taken.has(p) && p in (props as any),
    ownKeys: () => Reflect.ownKeys(props).filter((k) => !taken.has(k)),
    getOwnPropertyDescriptor: (_, p) =>
      !taken.has(p) && p in (props as any) ? descriptor(p) : undefined,
  });

  return [...groups, rest] as any;
}

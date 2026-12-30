/**
 * Keyed list reconciliation primitives, the reactive foundation for `<For>`,
 * `<For by>` and `<Index>` (mirrors SolidJS `mapArray`/`keyArray`/`indexArray`).
 *
 * Each maps a reactive array to an array of mapped values and reuses per-item
 * reactive scopes across updates so only changed items re-run their map fn. Every
 * mapped item lives in its own `createRoot`, so it has a disposable owner scope
 * this is what keeps list items owner-stable (the thing ad-hoc array handling gets
 * wrong).
 */
import { type Accessor, type Signal, createMemo, createRoot, createSignal, onCleanup, untrack } from './graph/compat.js';
import { G } from './graph/state.js';
import { type Owner, createChildOwner, disposeRoots } from './graph/runtime.js';

type ListSource<T> = Accessor<readonly T[] | null | undefined | false>;

interface ListOptions {
  /** Returned (as-is, not wrapped) when the list is empty/nullish. */
  fallback?: () => any;
}

/** A mapped item, which lives as long as its key stays in the list. */
interface Entry<T, U> {
  key: unknown;
  rendered: U;
  /** The item's root. Opened here and not by `createRoot`, which costs each row three functions. */
  owner: Owner;
  at: number;
  /** Made when the item first reads its index: most never do. */
  index: Signal<number> | null;
  /** The live item of a list keyed by function. */
  item: Signal<T> | null;
  /** The run that last placed it, which tells a kept entry from a removed one. */
  run: number;
}

/** What `mapArray` and `keyArray` share. Without `keyFn` an item is its own key, passed as it is. */
function mapByKey<T, U>(
  list: ListSource<T>,
  keyFn: ((item: T) => unknown) | null,
  mapFn: (item: any, index: Accessor<number>) => U,
  options: ListOptions | undefined,
  name: string,
): Accessor<U[]> {
  let items: Entry<T, U>[] = [];
  let run = 0;

  const clear = () => {
    disposeRoots(items.map((entry) => entry.owner));
    items = [];
  };
  onCleanup(clear);

  // Called untracked, by the memo below.
  const create = (value: T, key: unknown, at: number): Entry<T, U> => {
    const parent: Owner | null = G.owner;
    const entry: Entry<T, U> = { key, rendered: undefined as U, owner: createChildOwner(parent), at, index: null, item: null, run };
    G.owner = entry.owner;
    try {
      // A signal set by the reconciliation below. A memo that read the whole list made every
      // list write recompute every row; this way only a row whose item changed is notified. It
      // also holds the last value while the array is mid-shrink, before the row is disposed.
      if (keyFn) entry.item = createSignal(value);
      entry.rendered = mapFn(entry.item ? entry.item[0] : value, () =>
        (entry.index ??= createSignal(entry.at, { name: 'row index' }))[0](),
      );
    } finally {
      G.owner = parent;
    }
    return entry;
  };

  return createMemo<any>(() => {
    const next = (list() || []) as readonly T[];
    return untrack(() => {
      if (next.length === 0) {
        clear();
        return options?.fallback ? options.fallback() : [];
      }

      run++;
      const result: Entry<T, U>[] = new Array(next.length);
      const keep = (entry: Entry<T, U>, value: T, at: number) => {
        entry.run = run;
        entry.at = at;
        entry.index?.[1](at);
        entry.item?.[1](() => value);
        result[at] = entry;
      };
      // Items still in their place first. Only the others are looked up, so a swap in a long
      // list looks up two, and appended ones none.
      let moved: number[] | undefined;
      const keys: unknown[] = keyFn ? new Array(next.length) : (next as readonly unknown[] as unknown[]);
      for (let i = 0; i < next.length; i++) {
        const key = keyFn ? (keys[i] = keyFn(next[i])) : next[i];
        const entry = items[i];
        if (entry && entry.key === key) keep(entry, next[i], i);
        else if (entry || moved) (moved ??= []).push(i);
        else result[i] = create(next[i], key, i);
      }
      if (moved) {
        const byKey = new Map<unknown, Entry<T, U>>();
        for (const entry of items) if (entry.run !== run && !byKey.has(entry.key)) byKey.set(entry.key, entry);
        for (const i of moved) {
          const entry = byKey.get(keys[i]);
          if (entry && entry.run !== run) keep(entry, next[i], i);
          else result[i] = create(next[i], keys[i], i);
        }
      }
      disposeRoots(items.filter((entry) => entry.run !== run).map((entry) => entry.owner));
      items = result;
      return result.map((entry) => entry.rendered);
    });
  }, undefined, { name, ownsBranches: true });
}

/**
 * Reference-keyed map. Reuses an item's mapped value while the same value (by
 * `===`) stays in the list; new values get a fresh root + index signal; removed
 * values are disposed. The map fn receives the plain value (a snapshot) and a
 * reactive index accessor. Backs `<For>`.
 */
export function mapArray<T, U>(
  list: ListSource<T>,
  mapFn: (item: T, index: Accessor<number>) => U,
  options?: ListOptions,
): Accessor<U[]> {
  return mapByKey(list, null, mapFn, options, 'mapArray');
}

/**
 * Key-function map. Like `mapArray` but reuse is keyed by `keyFn(item)` (so the
 * same key survives object recreation), and the map fn receives a *live* item
 * accessor: a per-entry signal the reconciliation sets, so a new object under
 * the same key propagates without the whole list being re-read per row.
 * Backs `<For by={...}>`.
 */
export function keyArray<T, U>(
  list: ListSource<T>,
  keyFn: (item: T) => any,
  mapFn: (item: Accessor<T>, index: Accessor<number>) => U,
  options?: ListOptions,
): Accessor<U[]> {
  return mapByKey(list, keyFn, mapFn, options, 'keyArray');
}

/**
 * Index-keyed map. Reuse is keyed by *position*, growing adds slots, shrinking
 * disposes trailing slots, and when the value at a position changes only that
 * slot's item signal updates (the map fn is not re-run). The map fn receives a
 * live item accessor and a plain (stable) index. Backs `<Index>`.
 */
export function indexArray<T, U>(
  list: ListSource<T>,
  mapFn: (item: Accessor<T>, index: number) => U,
  options?: ListOptions,
): Accessor<U[]> {
  interface Slot { rendered: U; setItem: (v: T) => void; dispose: () => void; }
  let slots: Slot[] = [];

  onCleanup(() => { for (const s of slots) s.dispose(); slots = []; });

  return createMemo<any>(() => {
    const next = (list() || []) as readonly T[];
    return untrack(() => {
      if (next.length === 0) {
        for (const s of slots) s.dispose();
        slots = [];
        return options?.fallback ? options.fallback() : [];
      }

      const prevLen = slots.length;
      const nextLen = next.length;

      for (let i = prevLen; i < nextLen; i++) {
        let rendered!: U, setItem!: (v: T) => void, dispose!: () => void;
        const value = next[i];
        createRoot((d) => {
          dispose = d;
          const [item, setVal] = createSignal<T>(value);
          setItem = setVal as (v: T) => void;
          rendered = mapFn(item, i);
        });
        slots.push({ rendered, setItem, dispose });
      }

      for (let i = nextLen; i < prevLen; i++) slots[i].dispose();
      if (nextLen < prevLen) slots = slots.slice(0, nextLen);

      const survive = Math.min(prevLen, nextLen);
      for (let i = 0; i < survive; i++) slots[i].setItem(next[i]);

      return slots.map((s) => s.rendered);
    });
  }, undefined, { name: 'indexArray', ownsBranches: true });
}

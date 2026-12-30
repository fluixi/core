/**
 * The TC39-shaped reactive graph core.
 *
 * `State`, `Computed` and `Watcher` own the dependency graph and nothing else:
 * values, versions, source and observer edges, the lazy state machine, and
 * glitch-free pull evaluation. Ownership, scheduling, effects, suspense and
 * resources all live in `runtime.ts`, with the `create*` surface over them in
 * `compat.ts`.
 *
 * `../signal.ts` also implements a graph and is not the one that runs. It is
 * archive, reachable only through the `@fluixi/reactive/signal-legacy` entry, and
 * editing it changes nothing here. Its `Computation` and `signalObservers` are the
 * earlier spelling of what `Computed` and `Source.observers` do below, which is
 * the only reason to open it.
 *
 * The scheme is push the dirt, pull the value, as in Reactively, SolidJS and the
 * TC39 polyfill. A write pushes a maybe-dirty mark down to observers without
 * recomputing anything. A read pulls: upstream settles lazily and only what
 * actually changed recomputes, gated on equality. A read outside a tracking scope
 * subscribes to nothing.
 */

import { G } from './state.js';
import { Links } from './links.js';
import { enterReactiveRun, exitReactiveRun, reportReactiveRun, reportReactiveWrite } from './observe.js';
// `__DEV__` is folded by a build that defines it, so a bundler drops the devtools reporting it
// guards; without it the check reads NODE_ENV. Written inline at each use: a bundler keeps a
// function whose only caller sits behind a constant.
declare const __DEV__: boolean | undefined;
import { isDevelopment } from './dev-env.js';

// CLEAN, the cached value is current. CHECK, a source may have changed, so verify on
// read. DIRTY, recompute without checking.
// CHECK is what keeps a diamond from recomputing twice: a write marks direct observers
// DIRTY and everything downstream of them CHECK, so a transitive reader asks its
// sources whether their versions moved before it runs its own function.
const CLEAN = 0;
const CHECK = 1;
const DIRTY = 2;
type NodeState = typeof CLEAN | typeof CHECK | typeof DIRTY;

const CYCLE = 'Signal.Computed cannot read itself';

// The current consumer + untrack flag live on the shared globalThis-backed state (G)
// so duplicate module copies share one graph. `consumer`/`untracked` proxy them.

/** A thing that can be depended upon: holds observers + a monotonic version. */
abstract class Source {
  /** Computeds, and watched leaves, that read this node. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  observers: Links<Computed<any>> | null = null;
  /** Watchers eagerly observing this node, which is how `runtime.ts` schedules effects. */
  // Absent until watched, and so is `_equals` below until one is given: a field costs every node.
  declare watchers?: Set<Watcher>;
  /** Bumped whenever this node's value actually changes (equality-gated). */
  version = 0;

  /** Settle this node so a reader sees a current value/version. Overridden by Computed. */
  updateIfNecessary(): void {}

  /** Link the current consumer (if any) as an observer of this node. */
  protected track(): void {
    if (G.untracked) return;
    const consumer = G.consumer;
    if (!consumer) return;
    if (this.observers) this.observers.add(consumer);
    else this.observers = new Links(consumer);
    if (consumer.sources) consumer.sources.add(this);
    else consumer.sources = new Links<Source>(this);
  }
}

/** `equals: false`. */
const never = (): boolean => false;

export class State<T> extends Source {
  private _value: T;
  private declare readonly _equals?: (a: T, b: T) => boolean;

  constructor(value: T, options?: { equals?: ((a: T, b: T) => boolean) | false }) {
    super();
    this._value = value;
    if (options?.equals !== undefined) this._equals = options.equals || never;
  }

  get(): T {
    this.track();
    return this._value;
  }

  /** The current value without tracking, for consumers holding the node (`signal[$NODE]`). */
  get value(): T {
    return this._value;
  }

  set(next: T): void {
    if ((this._equals ?? Object.is)(this._value, next)) return;
    this._value = next;
    this.version++;
    // Who wrote it: once a write has propagated, nothing else records what caused it.
    if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveWrite(this, G.consumer);
    // Push: direct observers go DIRTY, their transitive observers CHECK.
    // Snapshot first. The scheduler is synchronous, so an effect can re-run part way
    // through this loop, and re-running re-subscribes it, which mutates `observers`.
    // Iterating the live Set would then reach the re-added node again, and again.
    if (this.observers) for (const o of [...this.observers]) o.markDirty(DIRTY);
    notifyWatchers(this);
  }

  /** Read without subscribing (peek). */
  peek(): T {
    return this._value;
  }
}

export class Computed<T> extends Source {
  private _value: T | undefined;
  protected _error: unknown;
  protected _threw = false;
  protected _initialized = false;
  protected _disposed = false;
  state: NodeState = DIRTY;
  /** @internal Settling now: checking its sources, or running. A read of it meanwhile is a cycle. */
  busy = false;
  /** Nodes this computation read on its last run. Rebuilt on every run. */
  sources: Links<Source> | null = null;
  protected readonly _fn: () => T;
  private declare readonly _equals?: (a: T, b: T) => boolean;

  constructor(fn: () => T, options?: { equals?: ((a: T, b: T) => boolean) | false }) {
    super();
    this._fn = fn;
    if (options?.equals !== undefined) this._equals = options.equals || never;
  }

  get(): T {
    // Cycle guard: a computed reading itself, directly or through others.
    if (this.busy) throw new Error(CYCLE);
    this.track();
    this.updateIfNecessary();
    if (this._threw) throw this._error;
    return this._value as T;
  }

  /**
   * Unlink from every source, for good. Without this, a source outlives the
   * computation and keeps it (and everything its function captured) reachable
   * through its observers set: a disposed list row stayed in memory that way.
   * The last value stays readable; the node simply never updates again.
   */
  dispose(): void {
    if (this._disposed) return;
    this._disposed = true;
    const { sources } = this;
    this.sources = null;
    this.unlink(sources);
  }

  /** Settle, if CHECK, verify sources; if DIRTY (or never run), recompute. */
  override updateIfNecessary(): void {
    // Busy: an observer in a cycle is asking whether this moved, and the run under way answers.
    if (this.busy || (this.state === CLEAN && this._initialized)) return;
    this.busy = true;
    try {
      this.settle();
    } finally {
      this.busy = false;
    }
  }

  private settle(): void {
    if (this._disposed) {
      // Disposed before anything read it: work the value out once, then unlink again. A memo
      // handed to code that reads it later (a guest's server render, after an await) read as
      // `undefined` otherwise.
      if (!this._initialized) {
        this._disposed = false;
        this.recompute();
        this.dispose();
      }
      return;
    }
    if (this.state === CHECK) {
      // Pull each source; if one recomputes to a new value it will have flipped
      // us to DIRTY (markDirty), so stop early.
      if (this.sources) {
        this.sources.forEach((s) => {
          if ((this.state as NodeState) !== DIRTY) s.updateIfNecessary();
        });
      }
    }
    if (this.state === DIRTY || !this._initialized) this.recompute();
    this.state = CLEAN;
  }

  /**
   * Drop the edges to `sources`, but for those the run under way read again: most runs read what
   * the last one did, and taking an edge out to put it back costs more than looking it up.
   */
  protected unlink(sources: Links<Source> | null): void {
    const kept = this.sources;
    sources?.forEach((s) => {
      if (!kept?.has(s)) s.observers?.delete(this);
    });
  }

  /** One run of the function. An effect has its own. */
  protected recompute(): void {
    const before = this.sources;
    this.sources = null;
    const prevConsumer = G.consumer;
    const prevUntracked = G.untracked;
    let watched = false;
    if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) watched = enterReactiveRun(this);
    G.consumer = this;
    G.untracked = false;
    let next: T;
    let threw = false;
    let err: unknown;
    try {
      next = this._fn();
    } catch (e) {
      threw = true;
      err = e;
      next = this._value as T;
    } finally {
      G.consumer = prevConsumer;
      G.untracked = prevUntracked;
      if (before) this.unlink(before);
      if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment()) && watched) exitReactiveRun();
    }

    const changed =
      !this._initialized ||
      this._threw !== threw ||
      (threw ? err !== this._error : !(this._equals ?? Object.is)(this._value as T, next));

    this._initialized = true;
    this._threw = threw;
    this._error = err;
    this._value = next;

    if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveRun(this);

    if (changed) {
      this.version++;
      // Our value moved -> observers that were merely CHECK must now recompute.
      // Marking runs no user code and never recomputes, so the set is walked
      // as it stands; State.set is the loop that needs a copy, not this one.
      this.observers?.forEach((o) => o.markDirty(DIRTY));
      notifyWatchers(this);
    }
  }

  /**
   * Push a maybe-dirty mark. A direct observer of a changed node gets DIRTY; its
   * own observers get CHECK (recurse), stopping where already marked, so the
   * push is O(newly-dirtied) and never recomputes.
   */
  markDirty(level: NodeState): void {
    if (this.state >= level) return;
    const wasClean = this.state === CLEAN;
    this.state = level;
    if (wasClean) {
      this.observers?.forEach((o) => o.markDirty(CHECK));
      notifyWatchers(this);
    }
  }

  peek(): T {
    if (this.busy) throw new Error(CYCLE);
    this.updateIfNecessary();
    if (this._threw) throw this._error;
    return this._value as T;
  }
}

function notifyWatchers(node: Source): void {
  if (!node.watchers) return;
  for (const w of [...node.watchers]) w._notify(node);
}

/**
 * Signal.subtle.Watcher, the only eager observation primitive. Its callback fires
 * when a watched signal MAY have changed; the callback must not read or write
 * signals. Effects are built on this and a scheduler, in `runtime.ts`.
 */
export class Watcher {
  private readonly _notifyFn: () => void;
  private readonly _watched = new Set<Source>();
  private _pending = new Set<Source>();

  constructor(notify: () => void) {
    this._notifyFn = notify;
  }

  watch(...nodes: Source[]): void {
    for (const n of nodes) {
      this._watched.add(n);
      (n.watchers ??= new Set()).add(this);
    }
  }

  unwatch(...nodes: Source[]): void {
    for (const n of nodes) {
      this._watched.delete(n);
      n.watchers?.delete(this);
      this._pending.delete(n);
    }
  }

  /** Watched nodes that may have changed since the last getPending(). */
  getPending(): Source[] {
    const out = [...this._pending];
    this._pending.clear();
    return out;
  }

  /** Drain pending without the array, for callers that only need it empty. */
  clearPending(): void {
    this._pending.clear();
  }

  /** @internal, a watched node became non-clean. Edge-triggered: notify once. */
  _notify(node: Source): void {
    if (!this._watched.has(node) || this._pending.has(node)) return;
    const wasEmpty = this._pending.size === 0;
    this._pending.add(node);
    if (wasEmpty) this._notifyFn();
  }
}

/** Signal.subtle.untrack: run `fn` without subscribing the current consumer. */
export function untrack<T>(fn: () => T): T {
  if (G.untracked) return fn();
  G.untracked = true;
  try {
    return fn();
  } finally {
    G.untracked = false;
  }
}

/** Signal.subtle.currentComputed, the computed currently evaluating, or null. */
export function currentComputed(): Computed<unknown> | null {
  return G.consumer;
}

/** Whether a node currently has observers/watchers (Signal.subtle.hasSinks). */
export function hasSinks(node: Source): boolean {
  return !!(node.observers && node.observers.size) || !!(node.watchers && node.watchers.size);
}

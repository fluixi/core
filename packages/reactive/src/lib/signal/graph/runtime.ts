/**
 * The runtime layer, on top of the graph core in `core.ts`.
 *
 * TC39 ships `State`, `Computed` and `Watcher` and stops there. Everything else a
 * framework needs is left to userland, and this module is that userland:
 *
 *   - Owner tree:   createRoot, onCleanup, getOwner, runWithOwner. No graph edges;
 *                   ownership is about disposal, not dependency.
 *   - Scheduler:    an effect queue with flushSync and batch.
 *   - effect():     a re-running side effect, a Computed that schedules itself
 *                   when marked, plus an owner.
 *
 * This is the live implementation. `@fluixi/reactive/signal` re-exports it through
 * `signal-next.ts`, and `compat.ts` puts the `create*` names over the top, so the
 * long-standing public API lands here.
 *
 * An effect schedules itself when a source marks it non-clean, and the re-run,
 * a tracked recompute, happens on flush. `Signal.subtle.Watcher` in `core.ts`
 * stays the eager primitive for outside observers.
 */
import { Computed, untrack } from './core.js';
import { G } from './state.js';
import {
  enterReactiveRun,
  exitReactiveRun,
  isObserved,
  reportReactiveContext,
  reportReactiveContextCreated,
  reportReactiveDispose,
  reportReactiveNode,
  reportReactiveRun,
} from './observe.js';
// `__DEV__` is folded by a build that defines it, so a bundler drops the devtools reporting it
// guards; without it the check reads NODE_ENV. Written inline at each use: a bundler keeps a
// function whose only caller sits behind a constant.
declare const __DEV__: boolean | undefined;
import { isDevelopment } from './dev-env.js';

// ── Ownership (TC39 has none) ────────────────────────────────────────────────
export interface Owner {
  cleanups: Array<() => void> | null;
  owned: Owner[] | null;
  parent: Owner | null;
  /** Context values provided at this scope: useContext walks up the parent chain. */
  contexts: Map<symbol, unknown> | null;
  /** Set once disposeOwner has torn this scope down; guards deferred work (e.g. a
   * queued onMount) from running against, and resurrecting, a dead owner. */
  disposed?: boolean;
  /** Roots in `owned` disposed on their own since it was last compacted. */
  released?: number;
  /**
   * The computation whose run made this scope: running it again may dispose the scope, so a
   * flush settles it before the effects inside.
   */
  madeBy: Computed<unknown> | null;
}

/**
 * A child scope of `parent`, attached so the parent's teardown disposes it too.
 *
 * For a derivation that re-runs: context still resolves up the chain from the
 * creation-time owner, while anything registered during a run belongs to this
 * scope and can be torn down before the next one: instead of accumulating on
 * the enclosing scope and only running when that finally dies.
 */
export function createChildOwner(parent: Owner | null): Owner {
  const owner = makeOwner(parent);
  if (parent) (parent.owned ??= []).push(owner);
  return owner;
}

/**
 * Tear down a scope's children and cleanups.
 *
 * `final: false` keeps the scope itself alive and reusable, what a re-running
 * derivation needs between runs.
 */
export function disposeScope(owner: Owner, final = true): void {
  disposeOwner(owner, final);
}

/** True once `owner` has been disposed. Deferred work should bail rather than run. */
export function isOwnerDisposed(owner: Owner | null): boolean {
  return !!owner && owner.disposed === true;
}

// Owner / scheduler / boundary-hook state all live on the shared globalThis-backed G
// (see ./state.ts) so duplicate module copies share one graph.

/** Add to a scope's list. A push onto `[]` reserves 17 places, and most scopes hold one or two. */
function append<T>(list: T[] | null, item: T): T[] {
  if (!list) return [item];
  if (list.length === 1) return [list[0]!, item];
  list.push(item);
  return list;
}

function makeOwner(parent: Owner | null): Owner {
  return { cleanups: null, owned: null, parent, contexts: null, madeBy: G.consumer };
}

// ── Context (TC39 has none: lives on the owner tree) ────────────────────────
export interface Context<T> {
  id: symbol;
  defaultValue: T | undefined;
  /** Component that stamps `value` for descendants: `<Ctx.Provider value={...}>children</Ctx.Provider>`. */
  // Returns `any` (not `unknown`) so a component whose body is `return Ctx.Provider(...)`
  //, e.g. <Router>, stays a valid JSX component. `unknown` is not assignable to the
  // JSX element type, which surfaced as TS2786 "X cannot be used as a JSX component".
  Provider: (props: { value: T; children?: unknown; debug?: boolean }) => any;
}

export function createContext<T>(defaultValue?: T, name?: string): Context<T> {
  // Named so a watcher can tell two of them apart. Nothing else reads the description.
  const id = Symbol(name ?? 'context');
  if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveContextCreated(id);
  const Provider = (props: { value: T; children?: unknown; debug?: boolean }): any => {
    // Stamp the value on a DEDICATED child owner, then read `children` under it: never
    // on the current owner directly. Two sibling <Ctx.Provider> elements used inline (no
    // wrapping component) run under the same ambient owner, so stamping there lets the
    // second clobber the first's entry, every descendant then resolves the last value.
    // A child scope isolates each Provider; because createMemo captures the owner at
    // creation, the children memos built while reading `props.children` here capture this
    // scope and resolve the right value even when rendered lazily (Portal/Show/For).
    if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveContext(id, 'provide', props.value);
    const parent = G.owner;
    const owner = makeOwner(parent);
    (owner.contexts = new Map()).set(id, props.value);
    if (parent) (parent.owned ??= []).push(owner);
    G.owner = owner;
    try {
      return props.children;
    } finally {
      G.owner = parent;
    }
  };
  return { id, defaultValue, Provider };
}

/** Read the nearest provided value for `context`, or its default. */
export function useContext<T>(context: { id: symbol; defaultValue?: T }): T | undefined {
  let o = G.owner;
  while (o) {
    if (o.contexts && o.contexts.has(context.id)) {
      const found = o.contexts.get(context.id) as T;
      if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveContext(context.id, 'read', found);
      return found;
    }
    o = o.parent;
  }
  if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveContext(context.id, 'read', context.defaultValue);
  return context.defaultValue;
}

/** Read `context` starting from a specific owner chain (not the current scope). */
export function readContextFrom<T>(owner: Owner | null, context: Context<T>): T | undefined {
  let o = owner;
  while (o) {
    if (o.contexts && o.contexts.has(context.id)) return o.contexts.get(context.id) as T;
    o = o.parent;
  }
  return context.defaultValue;
}

/** Run `fn` in a child scope that provides `value` for `context`. */
export function provide<T, R>(context: Context<T>, value: T, fn: () => R): R {
  const owner = makeOwner(G.owner);
  (owner.contexts = new Map()).set(context.id, value);
  if (G.owner) (G.owner.owned ??= []).push(owner);
  const prev = G.owner;
  G.owner = owner;
  try {
    return fn();
  } finally {
    G.owner = prev;
  }
}

// ── Suspend / error hooks, injected by the boundary layers so this file stays clear of them ──
/** Register how a thrown promise (a suspended read) is reported to a boundary. */
export function setSuspendHandler(
  fn: ((promise: Promise<unknown>, owner: Owner | null) => void) | null,
): void {
  G.onSuspend = fn;
}

/** Report a suspended read (thrown promise) to the nearest boundary from the current owner. */
export function reportSuspend(promise: Promise<unknown>): boolean {
  if (G.onSuspend) {
    G.onSuspend(promise, G.owner);
    return true;
  }
  return false;
}

/** Register how a thrown error is routed to an error boundary. Return true if handled. */
export function setErrorHandler(
  fn: ((error: unknown, owner: Owner | null) => boolean) | null,
): void {
  G.onError = fn;
}

export function getOwner(): Owner | null {
  return G.owner;
}

/** Set the current owner directly, returning the previous one. (Framework render glue.) */
export function setOwner(owner: Owner | null): Owner | null {
  const prev = G.owner;
  G.owner = owner;
  return prev;
}

export function runWithOwner<T>(owner: Owner | null, fn: () => T): T {
  const prev = G.owner;
  G.owner = owner;
  try {
    return fn();
  } finally {
    G.owner = prev;
  }
}

/** Register a teardown for the current owner scope. */
export function onCleanup(fn: () => void): void {
  if (!G.owner) return; // no owner -> not retained, runs never (matches Solid)
  // A disposed owner is dead, pushing here would recreate its (nulled) cleanups
  // array and never run, a leak. Run the teardown immediately instead, so a
  // teardown registered from deferred work (a queued onMount) still fires.
  if (G.owner.disposed) { fn(); return; }
  G.owner.cleanups = append(G.owner.cleanups, fn);
}

// `final` distinguishes a permanent teardown (the scope is gone: mark it disposed so
// deferred work bails) from an effect's between-runs cleanup (the owner is REUSED for
// the next run, so it must not be marked disposed). Children are always torn down
// permanently, only the effect's own owner survives a re-run.
function disposeOwner(owner: Owner, final = true): void {
  if (owner.disposed) return;
  const owned = owner.owned;
  if (owned) {
    for (let i = owned.length - 1; i >= 0; i--) disposeOwner(owned[i]);
    owner.owned = null;
    owner.released = 0;
  }
  if (owner.cleanups) {
    for (let i = owner.cleanups.length - 1; i >= 0; i--) owner.cleanups[i]();
    owner.cleanups = null;
  }
  if (final) owner.disposed = true;
}

/** Dispose a root before its parent does. */
export function disposeRoot(owner: Owner): void {
  if (owner.disposed) return;
  disposeOwner(owner);
  releaseRoot(owner);
}

/** Dispose roots of one parent, which then forgets them in one pass. */
export function disposeRoots(roots: Owner[]): void {
  for (const root of roots) disposeOwner(root);
  if (roots.length) releaseRoot(roots[0], roots.length);
}

/**
 * Forget a root disposed on its own. Its parent kept every one until its own end: a list that
 * lives as long as the page held a scope for each row it ever showed. Compacted once half are
 * dead, since looking each one up would make clearing a list quadratic.
 */
function releaseRoot({ parent }: Owner, count = 1): void {
  if (!parent?.owned) return;
  parent.released = (parent.released ?? 0) + count;
  if (parent.released * 2 < parent.owned.length) return;
  parent.owned = parent.owned.filter((owner) => !owner.disposed);
  parent.released = 0;
}

/**
 * Create a root reactive scope with explicit disposal (TC39 has no ownership). Untracked: what
 * runs in it belongs to it, so the computation that created it does not depend on its reads.
 */
export function createRoot<T>(fn: (dispose: () => void) => T): T {
  const owner = createChildOwner(G.owner);
  const prev = G.owner;
  G.owner = owner;
  try {
    return untrack(() => fn(() => disposeRoot(owner)));
  } finally {
    G.owner = prev;
  }
}

// ── Scheduler (TC39 has none): state on G (see ./state.ts) ───────────────────
export function setScheduler(fn: ((run: () => void) => void) | null): void {
  G.hostSchedule = fn ?? ((run) => void Promise.resolve().then(run));
}

function enqueue(e: EffectNode): void {
  if (e.queued) return;
  e.queued = true;
  G.queue.push(e);
  if (!G.scheduled && G.batchDepth === 0) {
    G.scheduled = true;
    G.hostSchedule(flushSync);
  }
}

/**
 * Bring up to date the computations around `effect`, outermost first. One of them may be about
 * to dispose it: content under a condition that just turned false must not run on the value that
 * closed it. A memo nothing reads is left alone, since nothing would have run it.
 */
function settleAround(effect: EffectNode, errors: unknown[]): void {
  let stale: Computed<unknown>[] | null = null;
  for (let owner: Owner | null = effect; owner; owner = owner.parent) {
    const by = owner.madeBy;
    if (by && by.state !== 0 && !by.busy) (stale ??= []).push(by); // 0: CLEAN in core.ts
  }
  while (stale?.length && !effect.disposed) {
    const by = stale.pop() as Computed<unknown>;
    // By its mark: an effect of another copy of this module is not an instance of this class.
    if ((by as EffectNode).queued) runQueued(by as EffectNode, errors);
    else if (by.observers?.size) by.updateIfNecessary();
  }
}

function runQueued(effect: EffectNode, errors: unknown[]): void {
  if (!effect.queued) return; // already run, ahead of an effect inside it
  effect.queued = false;
  try {
    effect.run();
  } catch (error) {
    errors.push(error);
  }
}

/**
 * Empty the queue without running it. Each effect must read as settled, and so must the memos
 * it reads: a mark left on either would stop the next write from reaching the effect.
 */
function dropQueue(): void {
  const dropped = G.queue as EffectNode[];
  // Settling a memo can queue another of its readers, which the loop then reaches too.
  for (const effect of dropped) effect.sources?.forEach((source) => source.updateIfNecessary());
  for (const effect of dropped) {
    effect.queued = false;
    effect.state = 0; // CLEAN in core.ts
  }
  G.queue = [];
}

/** Drain all pending effects now (synchronously). */
export function flushSync(): void {
  G.scheduled = false;
  // Re-entrancy guard: an effect that writes a signal during its run re-enqueues;
  // the running loop below picks that up, so a nested flushSync must be a no-op
  // (otherwise the same G.queue drains twice).
  if (G.flushing) return;
  G.flushing = true;
  let guard = 0;
  // An effect that throws must not stop the rest: those queued after it would be dropped
  // with their `queued` mark still set, so nothing could ever run them again. The first
  // error is rethrown once the queue is drained.
  const errors: unknown[] = [];
  try {
    while (G.queue.length) {
      if (++guard > 100000) {
        dropQueue();
        throw new Error('[fluixi] effect flush did not settle (cycle?)');
      }
      const batchOf = G.queue as EffectNode[];
      G.queue = [];
      for (const e of batchOf) {
        // Alone in the flush, nothing around it is stale: what reads that would be queued too.
        if (e.queued && batchOf.length > 1) settleAround(e, errors);
        runQueued(e, errors);
      }
    }
  } finally {
    G.flushing = false;
  }
  if (errors.length) throw errors[0];
}

/**
 * Run pending effects after a write completes, but only at the top level (not
 * inside a batch). A single write thus marks the whole graph dirty first, then
 * flushes once (legacy-equivalent synchronous effects, glitch-free). The `G.flushing`
 * guard makes a write inside an effect a no-op here (the running loop drains it).
 */
export function afterWrite(): void {
  if (G.batchDepth === 0) flushSync();
}

/** Group writes so dependent effects flush once, at the end. */
export function batch<T>(fn: () => T): T {
  G.batchDepth++;
  try {
    return fn();
  } finally {
    if (--G.batchDepth === 0) flushSync();
  }
}

// ── effect(): a Computed that schedules itself ──────────────────────────────
// The effect is its own Computed: when a source marks it from clean to dirty
// or check it enqueues itself, and the flush pulls the recompute. The earlier
// shape held a separate Computed plus a Watcher with two sets per effect,
// which cost three of each per list row.
// It is its own owner too: what a run creates belongs to the effect itself.
class EffectNode extends Computed<void> implements Owner {
  cleanups: Array<() => void> | null = null;
  owned: Owner[] | null = null;
  readonly parent: Owner | null = G.owner;
  declare contexts: Map<symbol, unknown> | null;
  readonly madeBy: Computed<unknown> | null = G.consumer;
  queued = false;
  disposed = false;
  /** Disposes this effect: one function for the creating scope and for the caller of `effect`. */
  readonly stop = (): void => this.dispose();

  /** `carries`: what a run returns is `carried` to the next one. Otherwise a returned function is its cleanup. */
  constructor(fn: (carried?: any) => unknown, report: boolean, name: string | undefined, private readonly carries: boolean, private carried: unknown) {
    super(fn as () => void);

    // Before the first run. A render effect is reported too, marked as plumbing:
    // it is not worth drawing, but a node made inside one has to be able to find
    // its way back to the component that caused it.
    if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment()) && isObserved()) reportReactiveNode({ kind: 'effect', node: this, handle: this, internal: !report, ...(name ? { name } : {}) });

    // Initial synchronous run (Solid semantics). There is nothing to settle before it.
    this.busy = true;
    this.recompute();
    this.busy = false;
    this.state = 0; // CLEAN in core.ts
    if (this._threw) this.fail(this._error);

    // A first run that read no signal and left no cleanup, child or context means nothing
    // can run this effect again or needs tearing down, so the parent keeps no reference and
    // the node is collected: `() => row.id` on a plain row is one per row. Kept while
    // devtools listens, so the graph it draws matches what was written.
    if (!this.sources?.size && !this.cleanups && !this.owned && !this.contexts && !((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment()) && isObserved())) return;
    // Tie disposal to the creating scope, when the parent owner tears down it must
    // fully dispose this effect (unlink + body cleanups), not just run the body
    // cleanups. Register dispose() as a parent cleanup rather than as an owned tree.
    if (this.parent) this.parent.cleanups = append(this.parent.cleanups, this.stop);
  }

  /**
   * One run, in the effect's own scope. Straight through and not over the base class: a list
   * makes thousands of effects before the browser has compiled any of this. Nothing observes an
   * effect, so there is no value to compare and nobody to tell.
   */
  protected override recompute(): void {
    const before = this.sources;
    this.sources = null;
    const { consumer, untracked, owner } = G;
    let watched = false;
    if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) watched = enterReactiveRun(this);
    G.consumer = this;
    G.untracked = false;
    this._threw = false;
    this._error = undefined;
    try {
      // The previous run's cleanups and children. Not final: the owner is reused for this run,
      // so it must stay alive.
      if (this.owned || this.cleanups) disposeOwner(this, false);
      G.owner = this;
      const result = (this._fn as (carried: unknown) => unknown)(this.carried);
      if (this.carries) this.carried = result;
      else if (typeof result === 'function') onCleanup(result as () => void);
    } catch (e) {
      this._threw = true;
      this._error = e;
    } finally {
      G.consumer = consumer;
      G.untracked = untracked;
      G.owner = owner;
      if (before) this.unlink(before);
      if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment()) && watched) exitReactiveRun();
    }
    this._initialized = true;
    if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveRun(this);
  }

  override markDirty(level: Parameters<Computed<void>['markDirty']>[0]): void {
    const wasClean = this.state === 0; // CLEAN in core.ts
    super.markDirty(level);
    if (wasClean && this.state !== 0 && !this.disposed) enqueue(this);
  }

  run(): void {
    if (this.disposed) return;
    try {
      // peek, not get: an effect created while a memo computes runs at once, and tracking it
      // there made the memo depend on it, so the memo re-ran (and rebuilt its children)
      // whenever the effect's own sources changed.
      this.peek(); // recompute if dirty (re-runs the effect body)
    } catch (e) {
      this.fail(e);
    }
  }

  private fail(e: unknown): void {
    // A suspended read (createResource while pending) throws its promise. Report
    // it to the nearest Suspense boundary; the effect re-runs via normal
    // reactivity once the resource's state signal changes. Other errors propagate.
    if (e && typeof (e as { then?: unknown }).then === 'function' && G.onSuspend) {
      G.onSuspend(e as Promise<unknown>, this);
      return;
    }
    // Route a real error to the nearest error boundary; rethrow if none handled it.
    if (G.onError && G.onError(e, this)) return;
    throw e;
  }

  override dispose(): void {
    if (this._disposed) return;
    if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveDispose(this);
    super.dispose();
    disposeOwner(this);
  }
}

/**
 * A re-running side effect. Runs once now, then again (G.scheduled) when deps change. A function
 * it returns is its cleanup; with `carries`, what it returns is handed to its next run instead,
 * starting from `carried`.
 */
export function effect(fn: (carried?: any) => unknown, report = false, name?: string, carries = false, carried?: unknown): () => void {
  // Reported only when the caller says so. Every DOM binding is a render effect through this
  // same factory, and a graph holding one node per text node is not a graph anyone reads.
  return new EffectNode(fn, report, name, carries, carried).stop;
}

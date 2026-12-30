import {
  Accessor,
  createContext,
  createEffect,
  createErrorBoundary,
  createChildOwner,
  createMemo,
  disposeScope,
  getOwner,
  isSignal,
  onCleanup,
  provideErrorBoundary,
  runWithOwner,
  untrack,
  useContext,
  type Owner,
} from '@fluixi/reactive/signal';
import { isServer } from '../dom/server/host.js';
import { errorResponseStatus, setResponseStatus } from '../dom/server/request-context.js';

/**
 * Where the app is, for a boundary to tell when the content it caught an error from is gone.
 * A router provides it: `committed` is the location on screen, `current` the one being
 * navigated to (ahead of `committed` while the next page loads). None outside a router.
 */
export interface ErrorReset {
  committed: Accessor<string>;
  current: () => string;
}

/**
 * A boundary under a router clears its error once a page at another location is committed: the
 * failed page's error is not shown on the page that replaced it.
 */
export const ErrorResetContext = createContext<ErrorReset | undefined>(undefined);

/**
 * Clear `boundary` when a page at another location than the one it failed at is committed. The
 * failure is pinned to the location being navigated to when it happened: a page that fails
 * while it loads fails before it is committed, and committing it must not clear its own error.
 */
export function resetOnNavigation(reset: ErrorReset, boundary: { error(): unknown; reset(): void }): void {
  let failedAt: string | undefined;
  createEffect(() => {
    if (boundary.error() === undefined) failedAt = undefined;
    else failedAt ??= untrack(reset.current);
  });
  createEffect(() => {
    const at = reset.committed();
    untrack(() => {
      if (failedAt !== undefined && at !== failedAt && boundary.error() !== undefined) boundary.reset();
    });
  });
}

export interface ErrorBoundaryProps {
  /** Rendered when an error is caught. Receives the error as argument. */
  fallback: any | ((err: unknown, reset: () => void) => any);
  /** The children to try rendering. */
  children: any;
}

/**
 * Catches errors thrown by the children: while they are built, and later, in any effect or
 * memo they created, such as a route's data that failed to load.
 *
 * When a child throws, renders `fallback` instead. `fallback` can be a static value or a
 * function `(err, reset) => UI`; calling `reset()` clears the error and renders the children
 * again. A thrown promise is not an error: it goes to the nearest Suspense.
 *
 * In a server render the response takes the error's `status` when it is 400 to 599, 500
 * otherwise; a fallback can call `setResponseStatus` for another.
 *
 * Returns a memo: works in both JSX and `html` templates.
 *
 * @example JSX
 * <ErrorBoundary fallback={(err, reset) => (
 *   <div>Error: {String(err)} <button onClick={reset}>Retry</button></div>
 * )}>
 *   <RiskyComponent />
 * </ErrorBoundary>
 *
 * @example html template
 * ErrorBoundary({
 *   fallback: (err, reset) => html`<button @click=${reset}>Retry</button>`,
 *   children: html`${riskyContent}`,
 * })
 */
export function ErrorBoundary(props: ErrorBoundaryProps): Accessor<any> {
  // The reactive graph's boundary: an effect under it that throws reports here, through the
  // owner chain, however long after the children were built.
  const boundary = createErrorBoundary() as ReturnType<typeof createErrorBoundary> & { setError(e: unknown): void };

  const isPromise = (e: unknown) => !!e && typeof (e as { then?: unknown }).then === 'function';
  const showFallback = (err: unknown) => {
    // A page the server sends with a fallback in it is a failure. Set first, so a fallback can
    // set its own.
    if (isServer()) setResponseStatus(errorResponseStatus(err));
    return typeof props.fallback === 'function' ? props.fallback(err, boundary.reset) : props.fallback;
  };
  // Recorded after the current run: a write made while the boundary's own memo, or the insert
  // reading it, is still running is not seen by that run, so nothing would re-render.
  const report = (e: unknown) => {
    if (isPromise(e)) throw e;
    queueMicrotask(() => boundary.setError(e));
    return null;
  };

  // A function among the children is evaluated by whoever inserts the boundary's output, so
  // outside its scope: guard it here, so its error comes back to this boundary.
  const guard = (content: unknown): unknown => {
    if (Array.isArray(content)) return content.map(guard);
    if (typeof content !== 'function') return content;
    const fn = content as () => unknown;
    return () => {
      try {
        const value = guard(fn());
        // Content built by this call (an outlet's page) may have failed in one of its effects.
        const caught = isServer() ? boundary.caught() : undefined;
        return caught === undefined ? value : untrack(() => showFallback(caught));
      } catch (e) {
        // The server writes its HTML once, from this very read: the fallback goes in now.
        if (isServer() && !isPromise(e)) {
          boundary.setError(e);
          return untrack(() => showFallback(e));
        }
        return report(e);
      }
    };
  };

  // Outside the memo below, so it outlives the content the fallback replaced.
  const navigation = useContext(ErrorResetContext);
  if (navigation) resetOnNavigation(navigation, boundary);

  // The children live in a scope of their own: a memo runs under the owner it was created in,
  // so without one, content replaced by the fallback (or rebuilt after a reset) kept its effects
  // and never ran its cleanups.
  const parent = getOwner();
  let scope: Owner | null = null;
  const dropContent = () => {
    if (!scope) return;
    const owned = parent?.owned;
    const at = owned ? owned.indexOf(scope) : -1;
    if (at >= 0) owned!.splice(at, 1);
    disposeScope(scope);
    scope = null;
  };
  onCleanup(dropContent);

  return createMemo(() => {
    const err = boundary.error();
    untrack(dropContent);
    if (err !== undefined) return showFallback(err);
    scope = createChildOwner(parent);
    try {
      const content = runWithOwner(scope, () =>
        provideErrorBoundary(boundary, () => {
          // Read once: a children getter builds its content on every read.
          const children = props.children;
          // A memo, an Outlet's page for one, is read by whoever shows it: read here, each change
          // of it would drop the children and build them again.
          return guard(typeof children === 'function' && !isSignal(children) ? children() : children);
        }),
      );
      // On the server, an effect of the children that failed while they were built has only
      // been recorded so far: the content still holds the empty element it was writing into.
      const caught = isServer() ? boundary.caught() : undefined;
      return caught === undefined ? content : untrack(() => showFallback(caught));
    } catch (e) {
      // Thrown while building: the fallback now, and the error kept for reset().
      report(e);
      untrack(dropContent);
      return showFallback(e);
    }
  }, undefined, { name: 'ErrorBoundary', ownsBranches: true });
}

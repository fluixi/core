import { isServer } from './server/host.js';
import { NON_DELEGATED, delegatedSet, delegation } from './internal.js';
declare const __FLUIXI_SERVER__: boolean | undefined;

/**
 * Register global delegated event listener for the given event names.
 * Stores handlers as `element.$$eventname = handler` properties.
 */
export function delegateEvents(eventNames: string[]): void {
  if ((typeof __FLUIXI_SERVER__ !== 'undefined' ? __FLUIXI_SERVER__ : isServer())) return; // no document to attach to; events are inert in SSR
  for (const name of eventNames) {
    if (delegatedSet.has(name) || NON_DELEGATED.has(name)) continue;
    delegatedSet.add(name);
    // The first copy to get here owns the function every copy then registers, so a
    // second build cannot add a second listener for the same event.
    delegation.dispatch ??= delegatedEventHandler as EventListener;
    document.addEventListener(name, delegation.dispatch);
    if (delegation.scopes) for (const scope of delegation.scopes.keys()) scope.addEventListener(name, delegation.dispatch);
  }
}

/**
 * Where the last walker stopped, on the event. The next listener up starts there, so a handler
 * already run by a scope does not run again at the document. A string key, so every copy of the
 * runtime reads the same one.
 */
const WALKED = '__fx_walked';

/**
 * Delegate on `scope` as well as on the document, for a tree mounted inside another
 * framework's DOM. That framework listens at its root, below the document: without this its
 * parents' handlers run before the tree's, and `stopPropagation` in the tree cannot stop them.
 * Returns the release; a scope shared by several mounts keeps its listeners until the last one.
 */
export function scopeEvents(scope: EventTarget): () => void {
  const scopes = (delegation.scopes ??= new Map());
  const count = scopes.get(scope) ?? 0;
  scopes.set(scope, count + 1);
  const dispatch = (delegation.dispatch ??= delegatedEventHandler as EventListener);
  if (count === 0) for (const name of delegatedSet) scope.addEventListener(name, dispatch);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = scopes.get(scope)! - 1;
    if (left > 0) { scopes.set(scope, left); return; }
    scopes.delete(scope);
    for (const name of delegatedSet) scope.removeEventListener(name, dispatch);
  };
}

function delegatedEventHandler(e: Event): void {
  const key = `$$${e.type}`;
  // The element this listener sits on: the document, or a scope. Read before currentTarget is
  // redefined below.
  const bound = e.currentTarget;
  // Walk up from the actual target (handles shadow DOM via composedPath), or from where a
  // scope below stopped.
  let node: any = (e as any)[WALKED] ?? ((e.composedPath && e.composedPath()[0]) || e.target);
  // A handler reads `event.currentTarget` as the element it is attached to, as it would with
  // addEventListener. The browser reports the document, where the one real listener sits, so
  // `new FormData(event.currentTarget)` in an onSubmit threw. Reported per step, then the
  // native getter is put back.
  Object.defineProperty(e, 'currentTarget', { configurable: true, get: () => node ?? document });
  try {
    while (node && node !== bound) {
      const handler = node[key];
      if (handler && !node.disabled) {
        handler(e);
        if (e.cancelBubble) return; // stopPropagation was called
      }
      // Shadow DOM: step through to host if needed
      node = node.host && node.host !== node && node.host instanceof Element
        ? node.host
        : node.parentNode;
    }
    (e as any)[WALKED] = bound;
  } finally {
    delete (e as { currentTarget?: unknown }).currentTarget;
  }
}

/**
 * Add a delegated event handler: stores as $$eventname property
 */
export function addDelegatedEventListener(
  element: Element,
  name: string,
  handler: EventListener
): void {
  (element as any)[`$$${name}`] = handler;
  if (NON_DELEGATED.has(name)) {
    // Non-bubbling event (focus/blur/pointerenter/...): document delegation can't observe it, so
    // attach a direct listener once. A stable forwarder reads $$name so updating the handler
    // doesn't churn addEventListener/removeEventListener.
    const key = `__fx_${name}`;
    if (!(element as any)[key]) {
      const forwarder = (e: Event) => { (element as any)[`$$${name}`]?.(e); };
      element.addEventListener(name, forwarder);
      (element as any)[key] = forwarder;
    }
    return;
  }
  if (!delegatedSet.has(name)) {
    delegateEvents([name]);
  }
}

/**
 * Remove a delegated event handler
 */
export function removeDelegatedEventListener(element: Element, name: string): void {
  delete (element as any)[`$$${name}`];
  const key = `__fx_${name}`;
  const forwarder = (element as any)[key];
  if (forwarder) {
    element.removeEventListener(name, forwarder);
    delete (element as any)[key];
  }
}

/**
 * Check if an event should be delegated
 */
export function isDelegatedEvent(name: string): boolean {
  return !NON_DELEGATED.has(name);
}

/**
 * Apply `use:` custom directives. `value` is an array of `[directive, accessor?]`
 * pairs (the compiler's normalized shape); each directive is called
 * `directive(element, accessor)`. A bare function or single pair is tolerated so
 * the runtime is usable directly too.
 */
/**
 * Attach a NATIVE event listener (bypassing delegation) for `on:name` /
 * `@name.capture` bindings. `value` is a handler or `[handler, options]` where
 * options is an `AddEventListenerOptions` (`{ capture, once, passive }`).
 * Returns a disposer that removes the listener.
 */
export function addNativeEventListener(element: Element, name: string, value: any): () => void {
  let handler = value;
  let options: AddEventListenerOptions | undefined;
  if (Array.isArray(value)) { handler = value[0]; options = value[1]; }
  if (typeof handler !== 'function') return () => {};
  element.addEventListener(name, handler as EventListener, options);
  return () => element.removeEventListener(name, handler as EventListener, options);
}

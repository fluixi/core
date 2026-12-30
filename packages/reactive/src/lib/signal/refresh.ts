/**
 * The moments a page's data may have gone out of date while nobody looked: the tab coming back
 * into view or its window taking the focus, the network coming back. One listener each per page,
 * installed on first use.
 */
import { hasPage } from './graph/realm.js';

export const REFRESH_EVENTS = ['focus', 'online'] as const;
export type RefreshEvent = (typeof REFRESH_EVENTS)[number];

const handlers: Record<RefreshEvent, Set<() => void>> = { focus: new Set(), online: new Set() };
let installed = false;

function install(): void {
  if (installed || !hasPage()) return;
  // A native renderer can define both and have none of these events.
  if (typeof window.addEventListener !== 'function' || typeof document.addEventListener !== 'function') return;
  installed = true;
  const run = (event: RefreshEvent) => {
    for (const handler of [...handlers[event]]) handler();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') run('focus');
  });
  // Two windows side by side are both visible: switching between them is a focus, not a
  // visibility change. Firing twice costs nothing, readers of a key share one request.
  window.addEventListener('focus', () => run('focus'));
  window.addEventListener('online', () => run('online'));
}

/** Calls `handler` on each of `events` until the returned function runs. Does nothing outside a browser. */
export function onRefresh(events: readonly RefreshEvent[], handler: () => void): () => void {
  if (events.length === 0 || typeof window === 'undefined') return () => {};
  install();
  for (const event of events) handlers[event].add(handler);
  return () => {
    for (const event of events) handlers[event].delete(handler);
  };
}

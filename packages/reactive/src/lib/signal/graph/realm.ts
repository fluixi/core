/**
 * Whether this code runs for one page rather than for a server's many visitors.
 *
 * Decided by `document`, as `isServer` in `@fluixi/dom` does: a native renderer supplies a
 * document and no `window`, and some server runtimes define `window` and no document.
 */
export const hasPage = (): boolean => typeof document !== 'undefined';

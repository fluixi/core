/**
 * The id a module loaded on demand was built from, for the server to link its stylesheets.
 *
 * `@fluixi/start`'s server build tags the module each dynamic import resolves to, in a map kept
 * on `globalThis` so a copy of this module and the tagging code agree without importing each
 * other. Outside such a build (the browser, a test) nothing is tagged and nothing is found.
 */

/** The global map's key; the server build's tagging code uses the same one. */
export const MODULE_IDS_KEY = Symbol.for('fluixi.moduleIds');

const ids = ((globalThis as Record<symbol, unknown>)[MODULE_IDS_KEY] ??= new WeakMap<object, string>()) as WeakMap<object, string>;

/** The id `mod` was tagged with, if any. */
export function moduleIdOf(mod: unknown): string | undefined {
  return mod && typeof mod === 'object' ? ids.get(mod) : undefined;
}

/** The id the client build gives a loader, `() => import('…')`, of the module it loads. */
export const LOADER_ID_KEY = Symbol.for('fluixi.moduleId');
/** Where each lazy component whose loader has an id leaves its preload, by that id. */
const LAZY_MODULES_KEY = Symbol.for('fluixi.lazyModules');
const lazyModules = ((globalThis as Record<symbol, unknown>)[LAZY_MODULES_KEY] ??= new Map<string, () => Promise<void>>()) as Map<
  string,
  () => Promise<void>
>;

/** Called by `lazy`: `preload` loads the module `loader` names, if the build named it. */
export function registerLazyModule(loader: unknown, preload: () => Promise<void>): void {
  const id = typeof loader === 'function' ? (loader as unknown as Record<symbol, unknown>)[LOADER_ID_KEY] : undefined;
  if (typeof id === 'string' && !lazyModules.has(id)) lazyModules.set(id, preload);
}

/**
 * Loads the lazy components a server page rendered, named in its module lists, so each renders
 * at once while hydrating and adopts the server's markup. A module that defines further lazy
 * components registers them as it loads, so the lists are read again until nothing is left.
 */
export async function preloadRenderedModules(ids: readonly string[]): Promise<void> {
  const done = new Set<string>();
  for (;;) {
    const next = ids.filter((id) => !done.has(id) && lazyModules.has(id));
    if (next.length === 0) return;
    for (const id of next) done.add(id);
    await Promise.all(next.map((id) => lazyModules.get(id)!().catch(() => undefined)));
  }
}

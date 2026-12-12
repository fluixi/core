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

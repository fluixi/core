export * from './utils.js';
export * from './runtime.js';
// Shared helpers stay private; these two types were public and remain so.
export type { Children, KeptServerContent } from './internal.js';
export * from './integration.js';
// Client barrel exposes only the server seam (flag + guards). The ServerNode
// classes are registered through host.ts and exported from @fluixi/dom/server, so
// they stay out of client bundles.
export {
  isServer,
  setServerMode,
  isDomNode,
  isDomElement,
  isDomText,
  getServerRender,
  getServerRenderForHost,
} from './server/host.js';
// A lazy component records its module as it renders on the server: the host links its CSS.
export { collectModule } from './server/modules.js';
export { Island, hydrateIslands, type IslandProps, type IslandRegistry } from './island.js';
export { waitForServer } from './wait-for-server.js';
// hydrate() is the heavy DOM-reuse walker, its own module so render-only apps
// tree-shake it. The small cursor helpers stay in the weightless state module.
export { hydrate, hydrateChildren, hydrateNodes, hydrateRange, type HydrateRangeOptions } from './hydration.js';
export {
  captureHydrationCursor,
  runHydrationAt,
  runWithoutHydration,
  hydrateAdvancePast,
  beginAppHydration,
  endAppHydration,
  isAppHydrationPending,
  whenAppHydrated,
  HYDRATION_KEY,
  FOREIGN_ATTRIBUTE,
  isHydrating,
  afterHydrationPass,
} from './hydration-state.js';
export { setKeyScope, removeUnclaimedKeyed, clearHydrationKeys, createUniqueId, useHydrationKeys } from './hydration-keys.js';
export type {CreateComponentReturnType, CreateComponent} from './types.js'

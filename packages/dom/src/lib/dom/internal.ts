import { isDevelopment } from './dev-env.js';
import { isServer, getServerNodes } from './server/host.js';
import { hydration, getHydrationWalker } from './hydration-state.js';
declare const __DEV__: boolean | undefined;
declare const __FLUIXI_SERVER__: boolean | undefined;

// Types

export type Accessor<T> = () => T;
export type Children =
  | Node
  // Mixed, as written by hand: `insert(el, [header, () => label(), panel])`. Each reactive member
  // updates on its own.
  | Children[]
  | string
  | number
  | boolean
  | null
  | undefined
  | (() => any);

// Constants

export const EMPTY_OBJ = {};

/** Where an element's own source position goes, for devtools to read back. */
export const LOC_TAG = '__fx_loc';

/** Only ever called with a position when the compiler recorded one. */
export function located<T extends Element>(element: T, at?: { file: string; line: number; column: number }): T {
  if (!(typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) return element;
  if (at) (element as unknown as Record<string, unknown>)[LOC_TAG] = at;
  return element;
}

// Event Delegation. SolidJS $$eventname property pattern
//
// Handlers are stored directly on DOM nodes as `node.$$click = handler`.
// The capture listener reads `node.$$click` directly, no Map lookups needed.
// This approach correctly handles e.preventDefault() and stopPropagation.

/**
 * Which events already have a document listener, shared across every copy of this module.
 *
 * On globalThis for the same reason the reactive graph is (see reactive's `graph/state.ts`):
 * a page can load more than one build of the runtime, and two standalone custom elements
 * is the ordinary way that happens. As a module-level `Set` each copy believed it was the
 * first, each added its own listener to the document, and every handler ran once per copy.
 * One click on a page with two elements counted twice.
 *
 * The dispatcher is stored beside it so the copies share one function rather than adding
 * an identical listener each.
 */
export interface DelegationState {
  names: Set<string>;
  dispatch?: EventListener;
  /** The capture listener every scope gets, shared the same way. */
  capture?: EventListener;
  /** Elements that delegate too, for trees mounted inside another framework, with a count of mounts. */
  scopes?: Map<EventTarget, number>;
}
export const DELEGATION_KEY = '__fluixi_delegated_events__';
export const delegation: DelegationState = ((globalThis as any)[DELEGATION_KEY] ??= {
  names: new Set<string>(),
});
export const delegatedSet = delegation.names;

// Events that don't bubble: must use direct addEventListener
export const NON_DELEGATED = new Set(['scroll', 'focus', 'blur', 'load', 'error', 'resize', 'mouseenter', 'mouseleave', 'pointerenter', 'pointerleave', 'gotpointercapture', 'lostpointercapture']);

// Utilities

export function createTextNode(value: string, anchor = false): Text {
  if ((typeof __FLUIXI_SERVER__ !== 'undefined' ? __FLUIXI_SERVER__ : isServer())) return getServerNodes().createText(value) as unknown as Text;
  // Anchors/placeholders (insert markers) are client-only insertion points, the server
  // serialized nothing for them, so they must never adopt a server text node. Only real
  // content goes through the hydration walker.
  if (hydration.active && !anchor) {
    const node = getHydrationWalker()?.hydrateText(value);
    if (node) return node;
  }
  return document.createTextNode(value);
}

// insertExpression

export const KEEP_SERVER_CONTENT = Symbol.for('fluixi.keepServerContent');

/** What {@link keepServerContent} returns. */
export interface KeptServerContent {
  readonly [KEEP_SERVER_CONTENT]: true;
  readonly adopt?: (nodes: Node[]) => void;
}

export function unwrap(value: unknown): unknown {
  while (typeof value === 'function') value = value();
  return value;
}

// spread

/**
 * Apply a props object to an element, and re-apply what changes.
 *
 * Handles every prop kind the compiler can emit: attributes, properties, events,
 * `class`/`style` in their object and string forms, `ref` and `use:`. Each reactive prop
 * gets its own effect, so a change touches one attribute rather than re-running the
 * element.
 *
 * `prevProps` is what was applied last, which is how a removed key is cleared rather
 * than left behind. A getter-backed prop stays reactive: the value is read inside the
 * effect, not when the object was built, which is what keeps `splitProps` and a
 * polymorphic wrapper live.
 */
/** Whether `key` is read through a getter, here or on a prototype: its value can change. */
export function isGetter(props: object, key: string): boolean {
  for (let source: object | null = props; source; source = Object.getPrototypeOf(source)) {
    const descriptor = Object.getOwnPropertyDescriptor(source, key);
    if (descriptor) return typeof descriptor.get === 'function';
  }
  return false;
}

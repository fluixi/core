import { createRenderEffect, reportReactiveBinding, isSignal, onCleanup } from '@fluixi/reactive/signal';
import { hydration, hydrationKeys, warnTextMismatch, isAdopted, ascendPast } from './hydration-state.js';
import { isDevelopment } from './dev-env.js';
import { isComponent } from '../component/modifiers.js';
import { isPromise } from '@utilsbi/is';
import { isDomText, isDomNode } from './server/host.js';
import { KEEP_SERVER_CONTENT, createTextNode } from './internal.js';
import type { Accessor, Children, KeptServerContent } from './internal.js';
declare const __DEV__: boolean | undefined;

export interface InsertOptions {
  marker?: Node;
  before?: boolean;
}

// Insert depth guard

let _insertDepth = 0;
const MAX_INSERT_DEPTH = 200;

/**
 * A reactive position: what one insert effect reads and where it writes. One object handed to the
 * effect as its carried value, since closures over the same fields were most of what a list row
 * allocated.
 */
interface Slot {
  read: () => any;
  parent: Node;
  marker: Node | undefined;
  current: Node | Node[] | null;
  /** Component thunks called once: the same function always gives the same output across runs. */
  cache: Map<Function, any> | undefined;
  adopted: boolean;
}

function runSlot(slot: Slot): Slot {
  // Only the first run adopts server nodes. A later run is an update, even when it happens
  // while the page around it is still hydrating (a custom element that adopted its content,
  // then got a new prop from the page): with the page's cursor it would claim nodes that
  // are already its own, or someone else's.
  const update = slot.adopted && hydration.active;
  slot.adopted = true;
  if (update) hydration.active = false;
  try {
    updateSlot(slot);
  } finally {
    if (update) hydration.active = true;
  }
  return slot;
}

/** Call a thunk once per cache: the same function always gives the same output. */
function callOnce(cache: Map<Function, any>, thunk: Function): any {
  if (!cache.has(thunk)) cache.set(thunk, thunk());
  return cache.get(thunk);
}

/** A component thunk's output, kept by the slot. The cache is made here: most slots hold no component. */
function build(slot: Slot, thunk: Function): any {
  _insertDepth++;
  try {
    return callOnce((slot.cache ??= new Map()), thunk);
  } finally {
    _insertDepth--;
  }
}

/** The value behind the functions a slot reads: signals, component thunks, plain wrappers. */
function resolve(slot: Slot, value: any): any {
  while (isSignal(value)) value = value();

  for (let depth = 0; typeof value === 'function' && depth < 50; depth++) {
    if (isComponent(value)) value = build(slot, value);
    else {
      const plain = !isSignal(value);
      value = value();
      if (plain && !isSignal(value) && !isComponent(value)) break;
    }
  }
  return value;
}

function updateSlot(slot: Slot): void {
  const { read, parent, marker } = slot;
  // The accessor, never its result: it carries the compiler's hole position, and calling it
  // again here builds the dom twice, during hydration, a duplicated subtree.
  //
  // Every run, because what this effect writes into moves as the value does.
  if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveBinding(marker ?? parent, 'content', undefined, read);

  // Not a signal: a memo returned from a component is stamped as one too, and caching it would
  // freeze its first value.
  let value: any = isComponent(read) && !isSignal(read) ? build(slot, read) : read();
  if (typeof value === 'function') value = resolve(slot, value);

  // An array can hide component thunks that only flattening meets; the cache
  // has to exist before it does, so those thunks keep their identity too.
  if (Array.isArray(value)) slot.cache ??= new Map();
  _insertDepth++;
  try {
    slot.current = insertExpression(parent, value, marker, slot.current, slot.cache);
  } finally {
    _insertDepth--;
  }
}

// insert

/**
 * Place content in a parent, and keep it current when the content is reactive.
 *
 * The other half of the compiler's output. `accessor` may be a value or a function: a
 * function is read inside a render effect, so the position updates on its own when
 * anything it read changes. That is where fine-grained updating actually happens, since
 * only this position is touched rather than the subtree around it.
 *
 * `marker` is the node the content sits before, which is what makes several holes in one
 * parent independent. `init` is what the position already holds, empty on a fresh clone
 * and the server's nodes when hydrating, so hydration reconciles against them instead of
 * building a second copy.
 */
export function insert(
  parent: Node,
  accessor?: Children | Accessor<Children> | null,
  /** Insert before this node. `null`: before an anchor of its own, appended (or at the hydration cursor). */
  marker?: Node | null,
  init?: Node | Node[] | null
): (() => Node | Node[] | null) | (Node | Node[] | null) {
  if (_insertDepth > MAX_INSERT_DEPTH) {
    console.error('[insert] Exceeded max call depth, possible infinite loop.');
    return () => null;
  }

  // Hydrating, the parent already holds every server child, so an appended anchor would sit
  // after later siblings and content that turns up later would land there. It goes where the
  // cursor stands once this slot has claimed its own content: before the next unclaimed node.
  const anchorAtCursor = marker !== undefined && !marker && hydration.active;
  if (marker !== undefined && !marker) {
    marker = createTextNode('', true);
    if (!anchorAtCursor) parent.appendChild(marker);
  }
  let current: Node | Node[] | null = init ?? null;

  if (typeof accessor !== 'function' && !isReactiveArray(accessor)) {
    _insertDepth++;
    try {
      // `current`, not null. The caller passes what is already in this slot, and for a
      // hydrating template hole that is the server's own nodes (`holeContent`). Dropping it
      // meant a static value never adopted: insertExpression saw an empty slot and appended
      // a second copy beside the server's, so `{cmd}` rendered the string twice.
      // Without an `init` this is null anyway, so nothing else changes.
      current = insertExpression(parent, accessor, marker, current);
    } finally {
      _insertDepth--;
    }
    if (anchorAtCursor) hydrationKeys()?.placeAnchor(parent, marker!);
    return () => current;
  }

  const slot: Slot = {
    read: typeof accessor === 'function' ? accessor : () => accessor,
    parent,
    marker,
    current,
    cache: undefined,
    adopted: false,
  };
  const dispose = createRenderEffect(runSlot as () => unknown, slot);
  if (anchorAtCursor) hydrationKeys()?.placeAnchor(parent, marker!);
  return () => { dispose(); return slot.current; };
}

function isReactiveArray(element: unknown): boolean {
  return Array.isArray(element) && element.some((v) => typeof v === 'function');
}

/** Insert an array's reactive member before its marker, and take its content out with the array. */
export function wireSlot(parent: Node, read: () => unknown, marker: Node): void {
  const dispose = insert(parent, read as () => any, marker) as () => Node | Node[] | null;
  onCleanup(() => cleanChildren(parent, dispose()));
}

/**
 * A value a component returns during hydration to leave its slot as the server rendered it:
 * `insert` keeps the nodes it holds there, and hands them to `adopt`. For a component that has
 * nothing to build yet (its code not loaded) and must not blank what the server sent. Returning
 * something else later replaces them.
 */
export function keepServerContent(adopt?: (nodes: Node[]) => void): KeptServerContent {
  return { [KEEP_SERVER_CONTENT]: true, adopt } as KeptServerContent;
}

function insertText(parent: Node, value: string, marker?: Node, current?: Node | Node[] | null): Node {
  // Alone in its element, as most text is. Set whole: the browser makes the node in the
  // element's own document, where one made here would first move out of the page's.
  if (!marker && !current && value && !hydration.active && parent.ownerDocument && !parent.firstChild) {
    parent.textContent = value;
    // A DOM without a `textContent` setter made nothing: insert a node below.
    if (parent.firstChild) return parent.firstChild;
  }

  if (Array.isArray(current)) current = current.length < 2 ? current[0] : cleanChildren(parent, current, marker);

  if (isDomText(current)) {
    if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment()) && hydration.active && current.data !== value) warnTextMismatch(current.data, value);
    current.data = value;
    return current;
  }

  // Hydrating, this is the server's text node, already in place: `insertBefore` leaves it.
  const node = createTextNode(value);
  replaceCurrent(parent, current, node, marker);
  return node;
}

export function insertExpression(
  parent: Node,
  value: Children,
  marker?: Node,
  current?: Node | Node[] | null,
  componentCache?: Map<Function, any>
): Node | Node[] | null {
  while (typeof value === 'function') value = (value as Function)();

  if (typeof value === 'string' || typeof value === 'number') return insertText(parent, String(value), marker, current);

  if (value == null || typeof value === 'boolean') return cleanChildren(parent, current, marker);

  if (hydrationKeys()?.keepContent(value, current)) return current ?? null;

  if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment()) && isPromise(value)) console.warn('[fluixi] A Promise was passed as a child and renders nothing. Load it with a resource and read it under <Suspense>.');

  if (isDomNode(value)) {
    // Hydration: the node was already produced from the server DOM (reused by
    // createNativeElement) and sits in `parent` in place: adopt it without
    // re-inserting, and ascend the cursor past its (already-walked) subtree.
    if (isAdopted(parent, value as Node)) {
      hydrationKeys()?.pass(value);
      return value;
    }
    if (current !== value) {
      joinDocument(parent, [value as Node]);
      replaceCurrent(parent, current, value as Node, marker);
    }
    return value;
  }

  if (Array.isArray(value)) {
    const array: Node[] = [];
    const currentArray = Array.isArray(current)
      ? current
      : current
      ? [current as Node]
      : [];

    // Collect reactive members so each gets its own fine-grained insert effect instead of being
    // read inline in this (enclosing) render effect.
    const reactiveSlots: Array<{ marker: Node; sig: any; wired?: boolean }> = [];
    // Nodes a slot adopted while hydrating: they are the slot's, not the array's to reconcile.
    const adopted = new Set<Node>();
    // Hydrating a hole: its server nodes are `current`, so the items (resolved here, after the
    // hole's accessor returned and its cursor was restored) claim from the first of them.
    const flatten = () => flattenArray(value as any[], array, parent, componentCache, reactiveSlots, adopted);
    const keys = hydration.active && currentArray.length && hydrationKeys();
    if (keys) keys.resume(currentArray[0] as Node, flatten);
    else flatten();
    const reconciled = reconcileArrays(parent, keys ? keys.slotOrder(parent, currentArray, adopted, reactiveSlots) : currentArray, array, marker);
    // Markers are now in the DOM: wire a per-slot reactive insert. insert() sets up a nested
    // render effect that re-inserts the member's content before its marker on change, so a bare
    // control-flow component return (<Show>/<Switch>/<For>) updates in place.
    //
    // The per-slot content lives OUTSIDE the reconcile array (only the marker is tracked), so if
    // this enclosing effect re-runs with a shorter array: e.g. a <For> item dropped, or its child
    // resolved to a memo (Provider -> component): reconcile removes the marker but would orphan the
    // content. Register a cleanup that removes the slot's nodes when its effect is torn down. This
    // only fires when the enclosing effect re-runs (the array itself changed); an in-place update
    // (e.g. <Show> toggling) never re-runs this effect, so it keeps updating in place.
    //
    // The marker stays: it is in this array, so the next reconcile removes it, and until then it
    // holds the position. The cleanup runs before the re-run, and removing the markers there left
    // the reconcile only detached nodes to place against, so with no `marker` the new content
    // went to the end of the parent, after the siblings that follow it.
    for (const slot of reactiveSlots) {
      if (!slot.wired) wireSlot(parent, slot.sig, slot.marker);
    }
    return reconciled;
  }

  if (expandElementObject && typeof value === 'object') {
    const expanded = expandElementObject(value);
    if (expanded !== value) return insertExpression(parent, expanded as Children, marker, current);
  }
  return cleanChildren(parent, current, marker);
}

// flattenArray: flatten a children array to DOM nodes. A signal whose result is a
// component thunk (e.g. a router memo returning a SuspenseThunk) is recursed through
// flattenArray, not read inline, so the thunk goes through componentCache and stays
// stable across navigations.
function flattenArray(
  arr: any[],
  result: Node[],
  parent: Node,
  componentCache?: Map<Function, any>,
  // When provided, a reactive member is not read inline (which would subscribe the enclosing
  // render effect and re-render the whole subtree on change). Instead it emits a placeholder
  // marker and records itself here; the array caller wires a fine-grained insert() per slot
  // after the markers are placed. This is what makes a bare control-flow component return
  // (a memo, e.g. <Show>) update in place, like an element child does.
  reactiveSlots?: Array<{ marker: Node; sig: any; wired?: boolean }>,
  // Filled while hydrating: nodes a reactive slot adopted in place (see below).
  adopted?: Set<Node>
): void {
  const nested = (value: any, slots: typeof reactiveSlots | null = reactiveSlots) =>
    flattenArray(Array.isArray(value) ? value : [value], result, parent, componentCache, slots ?? undefined, slots ? adopted : undefined);

  for (let i = 0; i < arr.length; i++) {
    let item = arr[i];

    // Where the caller collects slots, every reactive member is one: it gets its own insert and
    // updates on its own, so a change to one never runs, or rebuilds, its siblings. Elsewhere (an
    // array read inside an effect that owns it) plain functions are read here.
    while (!reactiveSlots && typeof item === 'function' && !isSignal(item) && !isComponent(item)) item = item();

    if (item == null || typeof item === 'boolean') continue;

    if (isDomNode(item)) {
      if (hydration.active) hydrationKeys()?.passMember(item);
      result.push(item);
      continue;
    }

    if (typeof item === 'function') {
      let resolved: any = item;

      // A pure component thunk (e.g. () => <div>) is called once and cached, so re-runs of the
      // enclosing render effect return the same nodes (keeps focus etc. stable across
      // navigations). Not a memo stamped as a component (an Outlet/Routes/Suspense output
      // returned via $component/asComponent): cached, a boundary that later switches from a
      // single node to an array would never update.
      const thunk = isComponent(item) && !isSignal(item);
      if (thunk || !reactiveSlots) {
        resolved = thunk ? callOnce((componentCache ??= new Map()), item) : item();
        // Unwrap plain wrappers; stop at signals and component thunks. Cached by reference: a
        // plain function a memo returns (`cond ? () => <JSX> : ...`) stays the same one until
        // the memo runs again, so the reconcile sees the same nodes and a focused input stays.
        while (typeof resolved === 'function' && !isSignal(resolved) && !isComponent(resolved)) {
          resolved = callOnce((componentCache ??= new Map()), resolved);
        }
      }

      if (typeof resolved !== 'function') nested(resolved);
      else if (reactiveSlots && (!thunk || isSignal(resolved))) {
        // Its own insert effect (see reactiveSlots), so it updates in place instead of
        // re-rendering the enclosing subtree.
        const marker = createTextNode('', true);
        const wired = !!adopted && hydration.active && !!hydrationKeys()?.claimSlot(parent, adopted, marker, resolved);
        result.push(marker);
        reactiveSlots.push({ marker, sig: resolved, wired });
      } else if (isSignal(resolved)) {
        // Read here, tracked by the enclosing render effect. Flattened, not normalized, so a
        // component thunk inside it goes through componentCache.
        while (isSignal(resolved)) resolved = resolved();
        nested(resolved, null);
      }
      continue;
    }

    if (isPromise(item)) {
      if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) console.warn('[fluixi] A Promise was passed as a child and renders nothing. Load it with a resource and read it under <Suspense>.');
      continue;
    }

    if (Array.isArray(item)) {
      nested(item);
      continue;
    }

    if (expandElementObject && typeof item === 'object') {
      const expanded = expandElementObject(item);
      if (expanded !== item) {
        nested(expanded, null);
        continue;
      }
    }

    const text = String(item);
    if (typeof item !== 'object' && !text.trim() && text !== ' ') continue;
    result.push(createTextNode(text));
  }
}

// reconcileArrays

function reconcileArrays(
  parent: Node,
  a: Node[],
  b: Node[],
  marker?: Node
): Node[] {
  // Pre-process: clone any node already owned by a different parent.
  // The Babel plugin hoists static elements to module-level, the same node
  // can appear in `b` for multiple parents simultaneously. Clone to avoid
  // stealing it from its current owner; future reconciles track the clone.
  //
  // A DocumentFragment is not such an owner. `cloneTemplate` hands back the clone still
  // sitting in its fragment, so a template-cloned element arrives here with a non-null
  // parent that nothing else refers to. Cloning it again threw away the node whose props
  // had just been applied: `cloneNode` copies attributes but not the event-handler
  // properties, so an element built from a template lost its handlers the moment it was
  // inserted as part of an array. Moving it out of the fragment is exactly right.
  //
  // `!= null`: a DOM implementation outside the browser (undom-ng, under NativeScript) leaves a
  // detached node's parentNode undefined.
  for (let i = 0; i < b.length; i++) {
    if (b[i] === a[i]) continue;
    const owner = b[i].parentNode;
    if (owner != null && owner !== parent && owner.nodeType !== 11) {
      b = b.slice();
      b[i] = b[i].cloneNode(true) as Node;
    }
  }

  joinDocument(parent, b);

  // SolidJS-style reconcile: skip common prefix/suffix by identity so unchanged
  // nodes (e.g. a focused <input> inside a stable parent div) are never removed.
  let bLength = b.length,
    aEnd   = a.length,
    bEnd   = bLength,
    aStart = 0,
    bStart = 0,
    // When `a` is empty fall back to marker so insertions land in the right slot.
    after: Node | undefined = aEnd > 0
      ? (a[aEnd - 1].nextSibling as Node | null | undefined) ?? undefined
      : marker,
    map: Map<Node, number> | null = null;

  while (aStart < aEnd || bStart < bEnd) {
    // 1. Common prefix: already in the right place, skip.
    if (a[aStart] === b[bStart]) {
      aStart++;
      bStart++;
      continue;
    }

    // 2. Common suffix: already in the right place, shrink window.
    while (aEnd > aStart && bEnd > bStart && a[aEnd - 1] === b[bEnd - 1]) {
      aEnd--;
      bEnd--;
    }

    // 3. Old list exhausted: insert remaining new nodes.
    if (aEnd === aStart) {
      const node: Node | undefined = bEnd < bLength
        ? bStart
          ? (b[bStart - 1].nextSibling as Node | null | undefined) ?? undefined
          : b[bEnd - bStart]
        : after;
      while (bStart < bEnd) insertBefore(parent, b[bStart++], node);
    }

    // 4. New list exhausted: remove remaining old nodes.
    else if (bEnd === bStart) {
      while (aStart < aEnd) {
        if ((!map || !map.has(a[aStart])) && a[aStart].parentNode === parent)
          parent.removeChild(a[aStart]);
        aStart++;
      }
    }

    // 5. Two-node swap (cross-endpoints match).
    else if (a[aStart] === b[bEnd - 1] && b[bStart] === a[aEnd - 1]) {
      const node = a[--aEnd].nextSibling;
      insertBefore(parent, b[bStart++], a[aStart++].nextSibling as Node | undefined);
      insertBefore(parent, b[--bEnd], node as Node | undefined);
      a[aEnd] = a[aStart - 1];
    }

    // 6. Map-based fallback for complex reordering.
    else {
      if (!map) {
        map = new Map();
        let i = bStart;
        while (i < bEnd) map.set(b[i], i++);
      }
      const index = map.get(a[aStart]);
      if (index != null) {
        if (bStart < index && index < bEnd) {
          let i = aStart, sequence = 1;
          while (++i < aEnd && i < bEnd) {
            if (!map.has(a[i]) || map.get(a[i]) !== index + sequence) break;
            sequence++;
          }
          if (sequence > index - bStart) {
            const node = a[aStart];
            while (bStart < index) insertBefore(parent, b[bStart++], node);
          } else {
            // Guard replaceChild, if a[aStart] was moved out by another effect, insert instead.
            if (a[aStart].parentNode === parent) {
              parent.replaceChild(b[bStart++], a[aStart++]);
            } else {
              insertBefore(parent, b[bStart++], after);
              aStart++;
            }
          }
        } else {
          aStart++;
        }
      } else {
        if (a[aStart].parentNode === parent) parent.removeChild(a[aStart]);
        aStart++;
      }
    }
  }

  return b;
}

// cleanChildren

/**
 * Put `node` where `current` was: in place of its first node, the rest removed, or before
 * `marker` when there was nothing, or nothing still in `parent`.
 */
function replaceCurrent(parent: Node, current: Node | Node[] | null | undefined, node: Node, marker?: Node): void {
  const first = Array.isArray(current) ? current[0] : current;
  if (first && first.parentNode === parent) {
    parent.replaceChild(node, first);
    if (Array.isArray(current)) cleanChildren(parent, current.slice(1), marker);
  } else insertBefore(parent, node, marker);
}

/** Whether `nodes` are the children of `parent`, all of them and in order. */
function isAllOf(parent: Node, nodes: Node[]): boolean {
  let child = parent.firstChild;
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i] !== child) return false;
    child = child.nextSibling;
  }
  return !child && nodes.length > 1;
}

export function cleanChildren(
  parent: Node,
  current?: Node | Node[] | null,
  marker?: Node
): null {
  if (current) {
    if (Array.isArray(current)) {
      if (isAllOf(parent, current)) parent.textContent = '';
      else for (let i = 0; i < current.length; i++) {
        if (current[i].parentNode === parent) parent.removeChild(current[i]);
      }
    } else if ((current as Node).parentNode === parent) {
      parent.removeChild(current as Node);
    }
  }
  return null;
}

/**
 * Move a template copy still in its inert document (a `plain` one, see `template`) into the page
 * before a node of the page goes in it. The other way round the browser would move that node
 * out of the page and back: `adoptedCallback` twice on a custom element, and a wrong
 * `ownerDocument` in between. Text has nothing to notice.
 */
function joinDocument(parent: Node, nodes: Node[]): void {
  const inert = parent.ownerDocument;
  if (!inert || inert.defaultView) return;
  const node = nodes.find((n) => n.nodeType !== 3 && n.ownerDocument !== inert);
  const root = parent.getRootNode();
  if (node && root !== inert) node.ownerDocument!.adoptNode(root);
}

// insertBefore
//
// DOM Runtime Guard: checks marker.parentNode === container before inserting.
// This prevents failures when markers are removed during route changes.

function insertBefore(parent: Node, node: Node, marker?: Node) {
  if (isAdopted(parent, node)) return;
  if (marker && marker.parentNode === parent) parent.insertBefore(node, marker);
  else parent.appendChild(node);
}


/**
 * Expands a `{ type, props }` element, the shape the uncompiled JSX runtime returns on the
 * server, into what its component renders; returns anything else as it is. Installed by that
 * runtime when it loads, so compiled code, which never makes these, does not carry it.
 */
let expandElementObject: ((value: object) => unknown) | null = null;

export function installElementObjects(expand: (value: object) => unknown): void {
  expandElementObject = expand;
}

import { HOLE_TAG } from './hydration-state.js';
import { isDevelopment } from './dev-env.js';
import { reportReactiveDirective, untrack, createRenderEffect, reportReactiveBinding, getOwner, runWithOwner, createEffect, onCleanup } from '@fluixi/reactive/signal';
import { setAttribute, JSX_PROPERTIES, isAttributeOnlyName, serverCustomElementProp, applyElementProp } from './utils.js';
import { isDomElement, isServer } from './server/host.js';
import { SVG_NAMESPACE } from '@utilsbi/html';
import { EMPTY_OBJ, NON_DELEGATED, delegatedSet, isGetter, unwrap } from './internal.js';
import { insert } from './insert.js';
import { applyUse, handleRef } from './runtime.js';
import { addDelegatedEventListener, addNativeEventListener, delegateEvents, removeDelegatedEventListener } from './events.js';
declare const __DEV__: boolean | undefined;
declare const __FLUIXI_SERVER__: boolean | undefined;

export interface SpreadOptions {
  element: Element;
  props: Record<string, any>;
  prevProps?: Record<string, any>;
  isSVG?: boolean;
  skipChildren?: boolean;
  /**
   * The tag is a custom element. The compiler sets this from the tag name; a caller that
   * builds props by hand can leave it out and the tag is read off the element instead.
   */
  isCustomElement?: boolean;
  /**
   * The props the compiler wrapped as accessors. A custom element's property can hold a
   * function (an action, a formatter), and a thunk the compiler made looks the same, so
   * without this list `action={signIn}` was called as an accessor: on a server render that
   * ran the action. With it, any other function is the value itself. A hand-built call that
   * leaves it out keeps treating every function as an accessor.
   */
  accessors?: readonly string[];
}

export type PropertyValue = any;
export type AttributeValue = string | number | boolean | null | undefined;

// Attributes & Properties

/**
 * A property, or none for `null` and `undefined` on a plain element. A custom element is given
 * them as values: its props are accessors on the instance, and deleting one removed the accessor,
 * so the element kept its last value and never saw a later one.
 */
const writableCache = new WeakMap<object, Map<string, boolean>>();

/**
 * Whether assigning `name` on `element` takes. `form` on a button and `list` on an input are
 * getters only: the value lives in the attribute, and assigning the property throws.
 */
function writable(element: object, name: string): boolean {
  const proto = Object.getPrototypeOf(element) as object | null;
  if (!proto) return true;
  let known = writableCache.get(proto);
  if (!known) writableCache.set(proto, (known = new Map()));
  let result = known.get(name);
  if (result === undefined) {
    result = true;
    for (let at: object | null = element; at; at = Object.getPrototypeOf(at) as object | null) {
      const found = Object.getOwnPropertyDescriptor(at, name);
      if (!found) continue;
      result = 'value' in found ? found.writable !== false : found.set !== undefined;
      break;
    }
    // An own property can differ per element: only what the prototype decides is kept.
    if (!Object.prototype.hasOwnProperty.call(element, name)) known.set(name, result);
  }
  return result;
}

export function setProperty(element: any, name: string, value: any): void {
  if (value == null && !element.localName?.includes('-')) delete element[name];
  else element[name] = value;
}

/**
 * Name each key of a class or style object as the directive it came from.
 *
 * `class:a class:b` are merged by the compiler into one classList prop, so the keys are the
 * only record that two directives were written.
 */
/**
 * A directive the compiler had to name, because the runtime sees only what it lowers to.
 * `bind:value` arrives as an ordinary value and an input handler.
 */
function reportMarked(element: Element, accessor: unknown): void {
  if (!accessor || typeof accessor !== 'function') return;
  const written = (accessor as unknown as Record<string, { name?: string }>)[HOLE_TAG]?.name;
  if (!written) return;
  const colon = written.indexOf(':');
  if (colon === -1) return;
  if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveDirective(element, written.slice(0, colon), written.slice(colon + 1), accessor);
}

function reportKeys(element: Element, kind: string, value: unknown): void {
  const from = typeof value === 'function' ? untrack(() => (value as () => unknown)()) : value;
  if (!from || typeof from !== 'object') return;
  if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) for (const key of Object.keys(from)) reportReactiveDirective(element, kind, key);
}

export function setDynamicAttribute(
  element: Element,
  name: string,
  accessor: any,
  isSVG = false
): () => void {
  reportMarked(element, accessor);
  if (typeof accessor !== 'function') {
    setAttribute(element, name, accessor, isSVG);
    return () => {};
  }
  return createRenderEffect(() => {
    if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveBinding(element, 'attribute', name, accessor);
    const value = typeof accessor === 'function' ? accessor() : accessor;
    setAttribute(element, name, value, isSVG);
  });
}

export function setDynamicProperty(element: any, name: string, accessor: any): () => void {
  if (typeof accessor !== 'function') {
    setProperty(element, name, accessor);
    return () => {};
  }
  reportMarked(element, accessor);
  return createRenderEffect(() => {
    if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveBinding(element, 'property', name, accessor);
    const value = typeof accessor === 'function' ? accessor() : accessor;
    setProperty(element, name, value);
  });
}

// Boolean attribute (`bool:name`): truthy renders the empty string, falsy removes it.
// setAttribute already does that for true/false, so coerce with !!.
export function setDynamicBoolAttribute(element: Element, name: string, accessor: any): () => void {
  if (typeof accessor !== 'function') {
    setAttribute(element, name, !!accessor);
    return () => {};
  }
  return createRenderEffect(() => {
    if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveBinding(element, 'attribute', name, accessor);
    const value = (accessor as () => unknown)();
    setAttribute(element, name, !!value);
  });
}

/**
 * Set className. Accepts string | string[] | Record<string,boolean> | null.
 */
export function setClassName(element: Element, value: any): void {
  if (value == null) { element.removeAttribute('class'); return; }

  if (typeof value === 'function') {
    // A render effect, like every other attribute binding: `spread` already wraps
    // class this way, so going through `applyProps` shouldn't schedule it later.
    createRenderEffect(() => {
      if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveBinding(element, 'attribute', 'class', value);
      setClassName(element, value());
    });
    return;
  }

  if (typeof value === 'string') { element.setAttribute('class', value); return; }

  if (Array.isArray(value)) {
    element.setAttribute('class', value.filter(Boolean).join(' '));
    return;
  }

  if (typeof value === 'object') {
    const classes = Object.keys(value)
      .filter((key) => {
        const v = value[key];
        return typeof v === 'function' ? v() : Boolean(v);
      })
      .join(' ');
    element.setAttribute('class', classes);
    return;
  }

  element.setAttribute('class', String(value));
}

/**
 * Apply a `classList`-style map `{ 'a b': condition }`, toggling each class on
 * the element. A condition may be a value or a reactive accessor; when
 * `disposers` is provided, accessor entries are wired with a render effect so
 * they update fine-grained (Solid-style `classList`).
 */
export function setClassList(
  element: Element,
  value: any,
  disposers?: Array<() => void>,
): void {
  if (!value || typeof value !== 'object') return;
  for (const name in value) {
    const on = value[name];
    if (typeof on === 'function' && disposers) disposers.push(createRenderEffect(() => toggleClasses(element, name, !!on())));
    else toggleClasses(element, name, !!(typeof on === 'function' ? on() : on));
  }
}

/**
 * One style property. A dashed name (`--gap`, `background-color`) goes through setProperty:
 * assigning it as a property of `element.style` is silently ignored for custom properties.
 * `null` and `undefined` clear it.
 */
function setStyleProperty(style: any, key: string, value: unknown): void {
  if (key.includes('-')) {
    if (value == null) style.removeProperty(key);
    else style.setProperty(key, String(value));
  } else style[key] = value == null ? '' : value;
}

// The keys an object style last set on an element, so the next object can clear the ones it
// no longer has.
const styleKeys = new WeakMap<object, Set<string>>();

/**
 * Apply a style: a string, an object of properties whose values may be accessors, or an array
 * of those applied in order (`style="..."` with `style:x` after it). With `disposers`, each
 * accessor gets its own render effect, so a change writes one property: `style:color=${c}`
 * touches `color` only.
 */
export function setStyle(element: any, _value: any, disposers?: Array<() => void>): void {
  // A function for the whole value moves as a whole: read it inside an effect, not once here.
  if (typeof _value === 'function' && disposers) {
    disposers.push(createRenderEffect(() => setStyle(element, unwrap(_value))));
    return;
  }
  const value = unwrap(_value);
  const previous = styleKeys.get(element);
  if (value == null) {
    styleKeys.delete(element);
    element.removeAttribute('style');
    return;
  }
  const keys = new Set<string>();
  const apply = (item: unknown): void => {
    if (typeof item === 'function' && disposers) {
      // A part that moves as a whole (a reactive `style=` next to `style:` keys).
      disposers.push(createRenderEffect(() => apply(unwrap(item))));
      return;
    }
    item = unwrap(item);
    if (item == null) return;
    if (typeof item === 'string') element.style.cssText = item;
    else if (Array.isArray(item)) for (const part of item) apply(part);
    else if (typeof item === 'object') {
      for (const key in item as Record<string, unknown>) {
        keys.add(key);
        const v = (item as Record<string, unknown>)[key];
        if (typeof v === 'function' && disposers) {
          disposers.push(createRenderEffect(() => setStyleProperty(element.style, key, unwrap(v))));
        } else setStyleProperty(element.style, key, unwrap(v));
      }
    }
  };
  if (Array.isArray(value)) for (const part of value) apply(part);
  else apply(value);
  // What the last object set and this one does not is cleared, not left behind.
  if (previous) for (const key of previous) if (!keys.has(key)) setStyleProperty(element.style, key, null);
  styleKeys.set(element, keys);
}

/**
 * A whole style value that moves: the branch `spread` takes for a function
 * `style`, as a helper the compiler can bind directly on a templated element.
 */
export function setDynamicStyle(element: any, accessor: any): void {
  if (typeof accessor !== 'function') {
    setStyle(element, accessor, []);
    return;
  }
  createRenderEffect(() => {
    if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveBinding(element, 'attribute', 'style', accessor);
    setStyle(element, accessor());
  });
}

/**
 * A whole classList map that moves: the branch `spread` takes for a function
 * `classList`, as a helper the compiler can bind directly on a templated element.
 */
export function setDynamicClassList(element: Element, accessor: any): void {
  if (typeof accessor !== 'function') {
    setClassList(element, accessor, []);
    return;
  }
  let prev: Record<string, unknown> | null = null;
  createRenderEffect(() => {
    if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveBinding(element, 'attribute', 'class', accessor);
    prev = updateClassList(element, accessor(), prev);
  });
}

/**
 * Apply a class map against the one applied before: only a class whose state changed is
 * touched, and a class whose key left the map is removed. The first run has no previous map
 * and applies every key, so a `false` still removes a class the markup set.
 */
function updateClassList(element: Element, value: unknown, prev: Record<string, unknown> | null): Record<string, unknown> | null {
  const next = value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  // The same object again was changed in place: nothing to compare it with, so apply it whole.
  if (next === prev) prev = null;
  if (prev) {
    for (const name in prev) {
      if (prev[name] && (!next || !(name in next))) toggleClasses(element, name, false);
    }
  }
  if (next) {
    for (const name in next) {
      const on = !!next[name];
      if (prev && on === !!prev[name] && name in prev) continue;
      // Nothing to remove from an element without classes: the common first run of a row.
      if (!on && !prev && !element.hasAttribute('class')) continue;
      toggleClasses(element, name, on);
    }
  }
  return next;
}

/** A class map key may hold several names separated by spaces. */
function toggleClasses(element: Element, key: string, on: boolean): void {
  if (!/\s/.test(key)) {
    if (key) element.classList.toggle(key, on);
    return;
  }
  for (const name of key.split(/\s+/)) if (name) element.classList.toggle(name, on);
}

const isClass = (key: string): boolean => key === 'class' || key === 'className';
const isStyling = (key: string): boolean => isClass(key) || key === 'classList' || key === 'style';

/**
 * The class of a props object. An element's own is compiled to `className`, and one handed on by
 * a component is `class` when written so. Where both meet, the later wins and an undefined one
 * gives way, as `mergeProps` does for a single name.
 */
function classOf(props: Record<string, any>): any {
  if (!('className' in props)) return props.class;
  if (!('class' in props)) return props.className;
  let value: unknown;
  for (const key in props) {
    const next = isClass(key) ? props[key] : undefined;
    if (next !== undefined) value = next;
  }
  return value;
}

/** The two names of a class are one binding, so neither overwrites the other when it moves. */
const bindingName = (key: string): string => (key === 'className' ? 'class' : key);
const readProp = (props: Record<string, any>, name: string): any => (name === 'class' ? classOf(props) : props[name]);
const moves = (props: Record<string, any>, name: string): boolean =>
  isGetter(props, name) || (name === 'class' && isGetter(props, 'className'));

/**
 * `class`, `classList` and `style` of a props object. Any of them may sit behind a getter, as
 * `class={active() ? 'on' : ''}` on a component does, so it is read again in an effect: applied
 * once, it kept its first value, and one that had none yet was never applied.
 */
function bindStyling(element: Element, props: Record<string, any>, key: string, value: any, own: (() => void)[]): void {
  const style = key === 'style';
  const list = key === 'classList';
  if (style || list) reportKeys(element, style ? 'style' : 'class', value);
  const read = typeof value === 'function' ? value : moves(props, key) ? () => readProp(props, key) : null;
  if (!read) {
    if (style) setStyle(element, value, own);
    else if (list) setClassList(element, value, own);
    else setClassName(element, value);
    return;
  }
  let last: unknown;
  let map: Record<string, unknown> | null = null;
  own.push(
    createRenderEffect(() => {
      if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveBinding(element, 'attribute', style ? 'style' : 'class', read);
      const next = unwrap(read);
      // Unchanged, as when only a sibling of the same spread moved: classes added from outside
      // stay. Undefined at first is the same case, and the markup keeps what it has.
      if (next === last && typeof next !== 'object') return;
      last = next;
      if (style) setStyle(element, next, []);
      else if (list) map = updateClassList(element, classMap(next), map);
      else {
        setClassName(element, next);
        // The attribute was written whole, `classList` names included.
        if (props.classList) updateClassList(element, classMap(props.classList), null);
      }
    }),
  );
}

/** A `classList` map with its accessors read. */
function classMap(value: unknown): Record<string, unknown> | null {
  const map = unwrap(value);
  if (!map || typeof map !== 'object') return null;
  const read: Record<string, unknown> = {};
  for (const name in map) read[name] = unwrap((map as Record<string, unknown>)[name]);
  return read;
}

export function spread(options: SpreadOptions): () => void {
  const {
    element,
    props,
    prevProps = EMPTY_OBJ as Record<string, any>,
    isSVG = false,
    skipChildren = false,
    isCustomElement,
    accessors,
  } = options;

  if (!element || !isDomElement(element)) {
    console.error('[spread] Error: element is not a DOM Element!');
    return () => {};
  }

  if (!props) {
    console.warn('[spread] Warning: props is undefined!');
    return () => {};
  }

  // Trust the element's real namespace over the compile-time isSVG flag: the codegen only marks
  // some SVG elements (e.g. <svg>/<defs>) and misses nested ones (<linearGradient>, <stop>). For
  // an actually-SVG element, a key like `x1` is `in element` (read-only SVGAnimatedLength), so the
  // property branch below would throw "Cannot set property x1". Detecting SVG by namespaceURI keeps
  // those on the setAttribute path. (Matters under hydration, where we adopt the real, correctly
  // namespaced server node.)
  const elementIsSVG = isSVG || (element as any).namespaceURI === SVG_NAMESPACE;

  // Binds one key; what it registers goes in `own`, so a key that leaves the props can be undone
  // alone. `fresh`: nothing was applied for this key before.
  const bindKey = (key: string, prev: any, fresh: boolean, own: (() => void)[]): void => {
    // JSX children of the element win over spread ones (the compiler says so with skipChildren).
    // Spread `children` are content, as in Solid: written as a property they threw (a read-only
    // property of every element), and on the server an attribute held a dump of a node.
    if (key === 'children') {
      if (!skipChildren) own.push(insert(element, () => props.children) as () => void);
      return;
    }
    const value = readProp(props, key);

    // On the first pass every previous value is undefined, so a getter with no value yet would
    // be skipped and never bound. Such a prop goes on to the generic binding below, which reads
    // it inside an effect; an unset handler, ref, directive or prefixed binding stays skipped.
    const unsetGetter = value === undefined && fresh && moves(props, key);
    if (value === prev && !unsetGetter) return;
    if (unsetGetter && (key === 'ref' || key === 'use' || key.startsWith('on') || key.includes(':'))) return;

    if (key === 'ref') { handleRef(value, element); return; }

    // Custom directives: `use=${dir}` / `use:name` / `use:name=${opts}`. The
    // compiler normalizes to an array of [directive, accessor?] pairs; each is
    // called with the element (accessor optional). Directives register their own
    // onCleanup, so run them in the current reactive owner.
    if (key === 'use') { applyUse(element, value); return; }

    // Native event binding: `on:click` / `@click.capture` / `@input.passive`.
    // Value is a handler or `[handler, options]`. Uses addEventListener (bypasses
    // delegation) so capture/once/passive work. Must precede the `on`-delegated
    // branch below (both start with "on").
    if (key.startsWith('on:')) {
      own.push(addNativeEventListener(element, key.slice(3), value));
      return;
    }

    // Forced bindings: prop:x always assigns the property, attr:x always sets the
    // attribute, bool:x toggles a boolean attribute, skipping the heuristic below.
    if (key.startsWith('prop:')) {
      if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveDirective(element, 'prop', key.slice(5), value);
      own.push(setDynamicProperty(element, key.slice(5), value));
      return;
    }
    if (key.startsWith('attr:')) {
      if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveDirective(element, 'attr', key.slice(5), value);
      own.push(setDynamicAttribute(element, key.slice(5), value, elementIsSVG));
      return;
    }
    if (key.startsWith('bool:')) {
      if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveDirective(element, 'bool', key.slice(5), value);
      own.push(setDynamicBoolAttribute(element, key.slice(5), value));
      return;
    }

    if (isStyling(key)) {
      bindStyling(element, props, key, value, own);
      return;
    }

    if (key.startsWith('on')) {
      const eventName = key.slice(2).toLowerCase();
      if (prev) removeDelegatedEventListener(element, eventName);
      if (value) addDelegatedEventListener(element, eventName, value);
      return;
    }

    // A custom element takes the property even when it does not have one yet.
    //
    // `key in element` is false until the element upgrades, so a page that renders
    // before `customElements.define` runs sent every value to an attribute, and an
    // object arrived as the string `[object Object]`. Upgrading afterwards did not
    // recover it: the property was never assigned, so the element had nothing to read.
    // Assigning it now leaves an own property that the element adopts on upgrade (see
    // the constructor in @fluixi/web-components/element).
    const custom = isCustomElement ?? element.localName.includes('-');
    const asProperty =
      JSX_PROPERTIES.has(key) ||
      (!elementIsSVG && key in element && writable(element, key)) ||
      (custom && !elementIsSVG && !isAttributeOnlyName(key));
    const functionValue =
      custom && !elementIsSVG && !isAttributeOnlyName(key) && accessors !== undefined && typeof value === 'function' && !accessors.includes(key);
    if (functionValue) {
      if ((typeof __FLUIXI_SERVER__ !== 'undefined' ? __FLUIXI_SERVER__ : isServer())) serverCustomElementProp(element, key, value);
      else setProperty(element, key, value);
      return;
    }
    if (custom && !elementIsSVG && !isAttributeOnlyName(key) && (typeof __FLUIXI_SERVER__ !== 'undefined' ? __FLUIXI_SERVER__ : isServer())) {
      // No element object on a server: see serverCustomElementProp.
      own.push(
        createRenderEffect(() => {
          let v = typeof value === 'function' ? (value as () => unknown)() : props[key];
          while (typeof v === 'function' && (v as () => unknown).length === 0) v = (v as () => unknown)();
          serverCustomElementProp(element, key, v);
        }),
      );
      return;
    }
    if (typeof value === 'function') {
      // Accessor value (`() => expr`): setDynamic* wraps it in its own effect.
      own.push(
        asProperty
          ? setDynamicProperty(element, key, value)
          : setDynamicAttribute(element, key, value, elementIsSVG),
      );
    } else {
      // A plain, non-function value may still be backed by a reactive getter:
      // component props compile to `get x() {...}`, and splitProps/mergeProps
      // forward those getters. Reading `props[key]` once (above) snapshots the
      // current value and drops the dependency, so the DOM never updates. Re-read
      // it inside a render effect so the getter's reads are tracked. (A truly
      // static value just runs the effect once with no deps: negligible.)
      own.push(
        createRenderEffect(() =>
          asProperty
            ? setProperty(element, key, props[key])
            : setAttribute(element, key, props[key], elementIsSVG),
        ),
      );
    }
  };

  const clearKey = (key: string): void => {
    if (key === 'children') return;
    if (key.startsWith('on')) {
      removeDelegatedEventListener(element, key.slice(2).toLowerCase());
    } else if (JSX_PROPERTIES.has(key)) {
      setProperty(element, key, null);
    } else {
      element.removeAttribute(key);
    }
  };

  const bound = new Map<string, (() => void)[]>();
  const bind = (key: string, prev: any, fresh: boolean): void => {
    const own: (() => void)[] = [];
    bound.set(key, own);
    bindKey(key, prev, fresh, own);
  };

  // What is read here only decides how each prop is bound; the bindings track their own values.
  // Tracked, the reads belonged to whatever was creating the element (a Show or For memo), which
  // then rebuilt it whenever a spread value changed.
  untrack(() => {
    for (const key in props) {
      const name = bindingName(key);
      if (!bound.has(name)) bind(name, readProp(prevProps, name), prevProps === EMPTY_OBJ);
    }
    for (const key in prevProps as Record<string, any>) if (!bound.has(bindingName(key))) clearKey(key);
  });

  // The key set can move too: a spread source computed from signals (`{...attrs()}`) gains or
  // loses keys. Listed in an effect of its own, it binds a key that appears and clears one that
  // goes, leaving the bindings of the keys that stay as they are.
  const owner = getOwner();
  const keysEffect = createRenderEffect(() => {
    const keys = new Set<string>();
    for (const key in props) keys.add(bindingName(key));
    untrack(() =>
      runWithOwner(owner, () => {
        for (const key of keys) if (!bound.has(key)) bind(key, undefined, true);
        for (const [key, own] of bound) {
          if (keys.has(key)) continue;
          own.forEach((d) => d());
          bound.delete(key);
          clearKey(key);
        }
      }),
    );
  });

  return () => {
    keysEffect();
    for (const own of bound.values()) own.forEach((d) => d());
  };
}

/**
 * Apply props to an element.
 * For event handlers, stores as $$eventname property for delegation.
 */
export function applyProps(element: Element, props: Record<string, any>, isSVG = false): void {
  let hasClass = false;
  for (const key in props) {
    // Before the read: a `get children()` builds the subtree, and the caller inserts its own.
    if (key === 'children') continue;
    const val = props[key];
    if (key === 'ref') { handleRef(val, element); continue; }
    if (key === 'use') { applyUse(element, val); continue; }
    if (key.startsWith('on:')) { addNativeEventListener(element, key.slice(3), val); continue; }
    // Forced bindings: see spread().
    if (key.startsWith('prop:')) {
      if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveDirective(element, 'prop', key.slice(5), val);
      setDynamicProperty(element, key.slice(5), val); continue;
    }
    if (key.startsWith('attr:')) {
      if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveDirective(element, 'attr', key.slice(5), val);
      setDynamicAttribute(element, key.slice(5), val, isSVG); continue;
    }
    if (key.startsWith('bool:')) {
      if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) reportReactiveDirective(element, 'bool', key.slice(5), val);
      setDynamicBoolAttribute(element, key.slice(5), val); continue;
    }
    if (key.startsWith('on') && key.length > 2) {
      const name = key.slice(2).toLowerCase();
      if (typeof val === 'function') {
        if (NON_DELEGATED.has(name)) {
          // Non-bubbling events (blur, focus, scroll...): store handler on the element
          // and attach a single stable forwarder listener. This avoids
          // addEventListener/removeEventListener churn when a reactive scope re-runs,
          // which would silently drop the listener via onCleanup before re-adding it.
          (element as any)[`$$${name}`] = val;
          const listenerKey = `__fx_${name}`;
          if (!(element as any)[listenerKey]) {
            const forwarder = (e: Event) => { (element as any)[`$$${name}`]?.(e); };
            element.addEventListener(name, forwarder);
            (element as any)[listenerKey] = forwarder;
          }
        } else {
          (element as any)[`$$${name}`] = val;
          if (!delegatedSet.has(name)) delegateEvents([name]);
        }
      }
      continue;
    }
    if (isClass(key)) {
      if (!hasClass) bindStyling(element, props, 'class', classOf(props), []);
      hasClass = true;
      continue;
    }
    if (isStyling(key)) {
      bindStyling(element, props, key, val, []);
      continue;
    }
    if (key === 'innerHTML') {
      // Accept a static string or a reactive accessor. A function is wrapped in an effect so
      // updates apply; a plain value is set once. (The previous code always called val(), which
      // threw on a static string, wiping content during hydration.)
      if (typeof val === 'function') {
        const dispose = createEffect(() => {
          let v: unknown = (val as () => unknown)();
          while (typeof v === 'function') v = (v as () => unknown)();
          (element as any).innerHTML = v;
        });
        onCleanup(() => dispose());
      } else {
        (element as any).innerHTML = val;
      }
      continue;
    }
    // Special case: <input>/<textarea> value: use DOM property assignment, not
    // setAttribute. Skip reactive updates while the element has focus so user
    // input is never interrupted and focus is never lost due to signal writes.
    if (key === 'value' && (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA')) {
      if (typeof val === 'function') {
        const dispose = createEffect(() => {
          let v = val();
          while (typeof v === 'function' && (v as Function).length === 0) v = v();
          // Only update if element is not currently focused: don't fight user input
          if (document.activeElement !== element) {
            (element as HTMLInputElement).value = v ?? '';
          }
        });
        onCleanup(() => { dispose(); });
      } else {
        // A plain value may still be backed by a reactive getter (component props
        // compile to `get value(){...}`, forwarded live through splitProps/mergeProps).
        // Re-read props[key] in a render effect so the getter's reads are tracked;
        // a static value just runs once. Same focus guard as the accessor branch.
        createRenderEffect(() => {
          if (document.activeElement !== element) {
            (element as HTMLInputElement).value = props[key] ?? '';
          }
        });
      }
      continue;
    }
    if (key === 'checked' && (element.tagName === 'INPUT')) {
      if (typeof val === 'function') {
        const dispose = createEffect(() => {
          let v = val();
          while (typeof v === 'function' && (v as Function).length === 0) v = v();
          // Only update if element is not currently focused: don't fight user input
          if (document.activeElement !== element) {
            (element as any).checked = v ?? '';
          }
        });
        onCleanup(() => { dispose(); });
      } else {
        // Plain value possibly behind a reactive getter: re-read live. See the
        // value branch above.
        createRenderEffect(() => {
          if (document.activeElement !== element) {
            (element as any).checked = props[key] ?? '';
          }
        });
      }
      continue;
    }

    // Special case: <select value=...>: must assign .value as DOM property
    // after options are in the DOM. We defer the initial run via queueMicrotask
    // (children/options are inserted synchronously after applyProps returns).
    if (key === 'value' && (element as Element).tagName === 'SELECT') {
      if (typeof val === 'function') {
        let firstRun = true;
        const dispose = createEffect(() => {
          let v = val();
          while (typeof v === 'function' && (v as Function).length === 0) v = v();
          if (firstRun) {
            firstRun = false;
            queueMicrotask(() => { (element as HTMLSelectElement).value = v ?? ''; });
          } else {
            (element as HTMLSelectElement).value = v ?? '';
          }
        });
        onCleanup(() => { dispose(); });
      } else {
        // Plain value possibly behind a reactive getter: re-read live, keeping the
        // first assignment deferred until the options are in the DOM.
        let firstRun = true;
        createRenderEffect(() => {
          const v = props[key];
          if (firstRun) {
            firstRun = false;
            queueMicrotask(() => { (element as HTMLSelectElement).value = v ?? ''; });
          } else {
            (element as HTMLSelectElement).value = v ?? '';
          }
        });
      }
      continue;
    }

    if (typeof val === 'function') {
      const dispose = createEffect(() => {
        let v = val()
        while((typeof v === 'function' && (v as Function).length===0)) v = v()
          // if(key==='opened'){
          //   console.log('opened is', val, element,v)
          // }
          applyElementProp(element, key, v, isSVG)
      });
                onCleanup(()=>{
                dispose()
              })
    } else {
      // Plain value possibly behind a reactive getter (component props compile to
      // `get x(){...}`, forwarded live by splitProps/mergeProps). Re-read props[key]
      // in a render effect so getter reads are tracked; a static value runs once.
      // Mirrors spread().
      createRenderEffect(() => applyElementProp(element, key, props[key], isSVG));
    }
  }
}

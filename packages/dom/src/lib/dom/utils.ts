import { isTrueFalseAttribute } from '@utilsbi/html';
import { isDomNode, isServer } from './server/host.js';
import { isSignal } from '@fluixi/reactive/signal';
import type { Accessor } from './internal.js';
// `false` in a production browser build (the Vite integration and the CDN builds define it), so
// a bundler drops the server branches; without it the check asks the runtime. Written inline at
// each use, as `__DEV__` is: a bundler keeps a function whose only caller sits behind a constant.
declare const __FLUIXI_SERVER__: boolean | undefined;
/**
 * @module @fluixi/core/dom
 *
 * This module provides utilities for DOM manipulation and queries.
 */

/**
 * Returns true for custom elements (tag name contains a hyphen per the Web
 * Components spec: e.g. `adf-accounts-selector`).
 */
export function isCustomElement(element: Element): boolean {
  return element.localName.includes('-');
}

/**
 * Set a prop on an element, choosing between DOM property assignment and
 * setAttribute based on:
 *   - Custom elements always receive complex values (object/array) as DOM
 *     properties so that Lit components get the rich value, not a serialised
 *     string.
 *   - A name that is only ever an attribute (`aria-label`, `android:icon`) is set as one, unless
 *     the element has a property of that name.
 *   - Primitives (string/number/boolean) and standard HTML elements go through
 *     the normal setAttribute path.
 */
export function applyElementProp(
  element: Element,
  name: string,
  value: any,
  isSVG = false,
): void {
  if (isCustomElement(element) && isAttributeOnlyName(name) && !(name in element)) {
    setAttribute(element, name, value, isSVG);
    return;
  }
  if (value == null) {
    element.removeAttribute(name);
    // A custom element's prop going back to null is a value it must see, not only a missing attribute.
    if (isCustomElement(element) && !(typeof __FLUIXI_SERVER__ !== 'undefined' ? __FLUIXI_SERVER__ : isServer())) (element as any)[name] = value;
    return;
  }

  if (isCustomElement(element)) {
    if ((typeof __FLUIXI_SERVER__ !== 'undefined' ? __FLUIXI_SERVER__ : isServer())) {
      serverCustomElementProp(element, name, value);
      return;
    }
    // if ((element as any)[name]!==value)
      (element as any)[name] = value;
    return;
  }
  setAttribute(element, name, value, isSVG);
}

/** Where a server node keeps the props its custom element was given. Read by @fluixi/web-components. */
export const SERVER_PROPS = Symbol.for('fluixi.serverProps');
/**
 * Set by @fluixi/web-components on a node it has rendered: a prop written after that render
 * (route data that settled, a signal that changed) reaches the element, which renders again.
 */
export const SERVER_PROP_SINK = Symbol.for('fluixi.serverPropSink');

/**
 * A custom element's prop during a server render.
 *
 * On the client a dashed tag takes its props as properties. On a server there is no element
 * object to hold one, and the markup is all that is sent, so a property assignment vanished
 * from the page: `<fx-counter step={2}>` rendered as `<fx-counter>`. A string or number goes
 * out as an attribute instead, a boolean as a present or absent one the way `disabled` does,
 * and anything else waits for the client, which assigns it as a property while hydrating.
 */
export function serverCustomElementProp(element: Element, name: string, value: unknown): void {
  // Every value, objects included, for the element's own server render to read back.
  const recorded = ((element as unknown as Record<symbol, Record<string, unknown>>)[SERVER_PROPS] ??= {});
  recorded[name] = value;
  (element as unknown as Record<symbol, ((name: string, value: unknown) => void) | undefined>)[SERVER_PROP_SINK]?.(name, value);
  if (value == null || value === false) element.removeAttribute(name);
  else if (value === true) element.setAttribute(name, '');
  else if (typeof value === 'string' || typeof value === 'number') element.setAttribute(name, String(value));
}


// Properties that should be set as properties, not attributes
export const JSX_PROPERTIES = new Set([
  'className',
  'value',
  'checked',
  'selected',
  'innerHTML',
  'innerText',
  'textContent',
  'indeterminate',
  'htmlFor',
]);

/**
 * Names that stay attributes on a custom element.
 *
 * Everything else goes to the property, because an element's own API is the reason it
 * has one. These are the global HTML attributes the browser reads off the attribute.
 * `slot` matters most: it decides where the element lands, so assigning it as a property
 * would leave the element unslotted.
 */
const ALWAYS_ATTRIBUTE = new Set([
  'id', 'class', 'className', 'style', 'slot', 'part', 'exportparts', 'is',
  'title', 'role', 'lang', 'dir', 'tabindex', 'hidden',
]);

/**
 * `aria-*` and `data-*` are attributes wherever they appear, and so is a prefixed name
 * (`android:icon`): no element reads a property called that.
 */
export function isAttributeOnlyName(name: string): boolean {
  return ALWAYS_ATTRIBUTE.has(name) || name.startsWith('aria-') || name.startsWith('data-') || name.includes(':');
}
/**
 * Sets an attribute on an element
 *
 * @example
 * ```typescript
 * import { setAttribute } from '@fluixi/core/dom';
 *
 * setAttribute(input, 'disabled', true);
 * setAttribute(div, 'data-id', '123');
 * ```
 */
export function setAttribute(
  element: Element,
  name: string,
  value: unknown,
  isSVG = false
): void {
  // null/undefined/false REMOVE the attribute (a conditionally-absent attribute must be omitted,
  // not rendered as ="undefined"/"false"); true renders as the empty string. An attribute whose
  // values are the words true and false takes them as text instead: `draggable=""` means auto.
  if (typeof value === 'boolean' && isTrueFalseAttribute(name)) {
    element.setAttribute(name, String(value));
    return;
  }
  if (value == null || value === false) {
    element.removeAttribute(name);
    return;
  }
  if (value === true) {
    element.setAttribute(name, '');
    return;
  }
  if (typeof value === 'object') {
    element.setAttribute(name, JSON.stringify(value));
    return;
  }
  element.setAttribute(name, String(value));
}

/**
 * Sets multiple styles on an element
 *
 * @example
 * ```typescript
 * import { setStyles } from '@fluixi/core/dom';
 *
 * setStyles(div, {
 *   backgroundColor: 'red',
 *   padding: '10px',
 *   display: 'flex'
 * });
 * ```
 */
function setStyles(
  element: any,
  styles: Partial<CSSStyleDeclaration>
): void {
  Object.assign(element.style, styles);
}

/**
 * Creates an element with attributes and children
 *
 * @example
 * ```typescript
 * import { createElement } from '@fluixi/core/dom';
 *
 * const button = createElement('button',
 *   { class: 'btn', disabled: true },
 *   'Click me'
 * );
 * ```
 */
export function createElement<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  attributes: Record<string, any> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tagName);

  Object.entries(attributes).forEach(([key, value]) => {
    if (key === 'class' || key === 'className') {
      element.className = value;
    } else if (key === 'style' && typeof value === 'object') {
      setStyles(element as HTMLElement, value);
    } else if (key.startsWith('on') && typeof value === 'function') {
      const event = key.slice(2).toLowerCase();
      element.addEventListener(event, value);
    } else {
      setAttribute(element, key, value);
    }
  });

  children.forEach((child) => {
    if (typeof child === 'string') {
      element.appendChild(document.createTextNode(child));
    } else {
      element.appendChild(child);
    }
  });

  return element;
}

export function isDOMNode(value: any): value is Node {
  return isDomNode(value);
}

export function makeArrayFlat(values: any[]) {
  if (!Array.isArray(values)) return values;
  if (values.length === 2 && values[1] === ' ') {
    if (Array.isArray(values[0])) return makeArrayFlat(values[0]);
    if (typeof values[0] === 'function') return values[0];
    return values[0];
  }
  if (values.length === 1 && typeof values[0] === 'function') return values[0];
  return values;
}

export function fnName(fn: Function) {
  if (typeof fn !== 'function') return null;
  return (fn as any)._name || fn.name || 'anonymous';
}

export function isSVGElement(tag: string): boolean {
  return (
    tag === 'svg' || tag === 'path' || tag === 'circle' || tag === 'rect' ||
    tag === 'line' || tag === 'polygon' || tag === 'polyline' || tag === 'ellipse' ||
    tag === 'g' || tag === 'defs' || tag === 'clipPath' || tag === 'text'
  );
}

// isAccessor: deprecated, kept for backward compat

export function isAccessor<T>(value: any): value is Accessor<T> {
  return typeof value === 'function' && value.length === 0 && isSignal(value);
}
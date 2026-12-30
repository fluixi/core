// The server seam the runtime imports from. Deliberately class-free so the
// ServerNode classes in ./nodes.ts stay out of client bundles, they get pulled
// in (and registered) only when @fluixi/dom/server loads.

// The mode and the node factory hang off the realm, not off this module.
//
// This file can exist twice. Each dist entry is bundled on its own, so `index.mjs` and
// `lib/dom/server-renderer.mjs` both carry a copy, and a bundler pulling in `@fluixi/dom`
// and `@fluixi/dom/server` gets two. With the flag as a module variable, renderToString
// flipped one and createNativeElement read the other, so a string render built real DOM
// and the serializer walked a NamedNodeMap expecting a Map. It only showed in a build:
// a dev server resolves both specifiers to the same source file.
const STATE: unique symbol = Symbol.for('fluixi.dom.server-host') as never;

interface HostState {
  server: boolean;
  nodes: ServerNodeFactory | null;
  render?: (app: () => unknown) => string;
  renderForHost?: (app: () => unknown) => string | Promise<string>;
}

const realm = globalThis as unknown as Record<PropertyKey, HostState | undefined>;
const state: HostState = (realm[STATE] ??= {
  server: typeof document === 'undefined',
  nodes: null,
});

/**
 * Whether nodes should be built as strings rather than DOM.
 *
 * A function rather than a live binding: a second copy of this module would keep its own
 * binding, and the two would disagree for the whole of a render.
 */
export function isServer(): boolean {
  return state.server;
}

/**
 * Turn server mode on or off for this realm.
 *
 * `renderToString` owns this and restores the previous value, so it is rarely called
 * directly. A test that needs to exercise a server path is the exception.
 */
export function setServerMode(on: boolean): void {
  state.server = on;
}

export interface ServerNodeFactory {
  createElement(tag: string, isSVG: boolean): any;
  createText(value: string): any;
  createComment(value: string): any;
  /** A pre-rendered static subtree, serialized verbatim. */
  createRaw(html: string): any;
  /** A template with holes, parsed into real nodes so the holes can be filled. */
  parseTemplate(html: string, isSVG: boolean): any;
}

// Shared for the same reason as the mode: the subpath registers the factory and the main
// entry is the one that asks for it, and those can be two copies of this file.
export function registerServerNodes(factory: ServerNodeFactory): void {
  state.nodes = factory;
}

export function getServerNodes(): ServerNodeFactory {
  if (!state.nodes) {
    throw new Error('[fluixi] server render ran before @fluixi/dom/server loaded');
  }
  return state.nodes;
}

// By `nodeType`, which holds for server nodes, for those of an iframe, and for a DOM that puts
// no classes on the global (NativeScript through undom-ng). instanceof covers a form with a
// control named `nodeType`, which shadows the property.
export function isDomNode(x: any): x is Node {
  return x?.nodeType > 0 || (typeof Node !== 'undefined' && x instanceof Node);
}
export function isDomElement(x: any): x is Element {
  return x?.nodeType === 1 || (typeof Element !== 'undefined' && x instanceof Element);
}
export function isDomText(x: any): x is Text {
  return x?.nodeType === 3;
}

/** Set by `@fluixi/dom/server`, so code outside it can render Fluixi to a string. */
export function registerServerRender(render: (app: () => unknown) => string): void {
  state.render = render;
}

/**
 * The sync string renderer of `@fluixi/dom/server`, once it is installed, for another framework
 * rendering a Fluixi component on the server. Undefined in a bundle that never loaded it.
 */
export function getServerRender(): ((app: () => unknown) => string) | undefined {
  return state.render;
}

/** Set by `@fluixi/dom/server`: the host render that waits for guests when it has to. */
export function registerServerRenderForHost(render: (app: () => unknown) => string | Promise<string>): void {
  state.renderForHost = render;
}

/**
 * The string renderer for a host that can wait: a string when the markup is complete, a
 * promise when a guest framework inside renders asynchronously. Undefined until installed.
 */
export function getServerRenderForHost(): ((app: () => unknown) => string | Promise<string>) | undefined {
  return state.renderForHost;
}

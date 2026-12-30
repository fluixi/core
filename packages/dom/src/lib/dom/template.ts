import { hydrationKeys, HYDRATION_KEY, hydration, getHydrationWalker } from './hydration-state.js';
import { isServer, getServerNodes } from './server/host.js';
import { isDevelopment } from './dev-env.js';
import { LOC_TAG } from './internal.js';
declare const __FLUIXI_SERVER__: boolean | undefined;
declare const __DEV__: boolean | undefined;

const templateCache = new Map<string, HTMLTemplateElement>();

/**
 * Parse static template HTML once and cache it by that string.
 *
 * Every clone of a template comes from one parse, which is most of why a compiled
 * template is cheap. The cache is keyed by the markup rather than by identity, so two
 * modules emitting the same HTML share the parse.
 */
export function createTemplate(html: string, isSVG = false): HTMLTemplateElement {
  const cached = templateCache.get(html);
  if (cached) return cached;

  const template = document.createElement('template');
  if (isSVG) { template.innerHTML = `<svg>${html}</svg>`; }
  else { template.innerHTML = html; }
  templateCache.set(html, template);
  return template;
}

/**
 * A node for a compiler-emitted static template, built the way the current environment
 * needs it.
 *
 * The three cases mirror {@link createNativeElement}, which is the point: a template has
 * to behave like the elements it replaces, or it works only in client-rendered apps,
 * which is exactly how it failed before this existed.
 *
 *  - **server**: carried as text and written out verbatim. Parsing it into elements
 *    only to serialize them straight back would be pure cost.
 *  - **hydrating**: adopt the server's existing subtree and skip past it. The subtree
 *    is inert, so there is nothing inside to wire up.
 *  - **client**: parse once (cached by HTML) and clone per instance, `plain` as in
 *    {@link template}.
 */
export function templateNode(
  html: string,
  tag: string,
  holes = false,
  isSVG = false,
  at?: TemplatePositions,
  plain = false,
): Node {
  const keys = hydrationKeys();
  const salt = keys ? keys.salt(html) : '';
  const key = keys ? keys.next(salt) : null;
  if ((typeof __FLUIXI_SERVER__ !== 'undefined' ? __FLUIXI_SERVER__ : isServer())) {
    // With holes the server needs real nodes for the hole content to be inserted into;
    // without them the string can be written out untouched, which is strictly cheaper.
    const nodes = getServerNodes();
    if (holes) {
      const node = nodes.parseTemplate(html, isSVG);
      if (key) node.setAttribute(HYDRATION_KEY, key);
      return node as unknown as Node;
    }
    return nodes.createRaw(key ? withKey(html, key) : html) as unknown as Node;
  }
  if (hydration.active) {
    const claimed = keys ? keys.claim(key, tag) : null;
    if (claimed) {
      // Adopted whole, as a static template is: the generated walk reaches the holes.
      hydration.cursor = claimed.nextSibling;
      keys?.handOwnerTree(claimed, html);
      return stampPositions(claimed, at);
    }
    // Adopt the server's root either way. With holes the generated walk reaches them
    // through the adopted tree, whose structure matches the template by construction.
    const node = getHydrationWalker()?.hydrateStatic(tag, salt);
    if (node) {
      keys?.handOwnerTree(node, html);
      return stampPositions(node, at);
    }
  }
  return stampPositions(copyRoot(hydration.active ? parsedRoot(html, isSVG) : freshRoot(html, isSVG, holes, plain), plain), at);
}

function parsedRoot(html: string, isSVG: boolean): Node {
  const parsed = createTemplate(html, isSVG).content.firstChild!;
  return isSVG ? parsed.firstChild! : parsed;
}

/** Roots copied when nothing is hydrating, by HTML: ordinary templates, then `plain` ones. */
const freshRoots = [new Map<string, Node>(), new Map<string, Node>()];

/**
 * The root to copy for nodes the browser creates. Nothing will hydrate them, so the markers that
 * show where a hole's server content starts and ends come off once, here, instead of being
 * copied every time. The closing one stays where it holds a place: before a sibling, or in a
 * template with a ref or `use:`, whose element other code may append to.
 */
function freshRoot(html: string, isSVG: boolean, holes: boolean, plain: boolean): Node {
  const roots = freshRoots[plain ? 1 : 0]!;
  let root = roots.get(html);
  if (!root) {
    root = parsedRoot(html, isSVG);
    if (holes) dropMarkers((root = root.cloneNode(true)), plain);
    roots.set(html, root);
  }
  return root;
}

function dropMarkers(parent: Node, trailing: boolean): void {
  for (let child = parent.firstChild; child; ) {
    const next: ChildNode | null = child.nextSibling;
    const data = child.nodeType === 8 && (child as Comment).data;
    if (data === 'fx' || (trailing && data === 'fx/' && !next)) parent.removeChild(child);
    else dropMarkers(child, trailing);
    child = next;
  }
}

/**
 * A copy of a template's root element. Taken from the root itself: copying the whole fragment
 * built a fragment per call only to take its first child.
 */
function copyRoot(root: Node, plain: boolean): Node {
  return plain ? root.cloneNode(true) : copyIntoDocument(root);
}

/**
 * A compiled template for code that only renders in the browser: parsed on first use, then
 * cloned per call. Code compiled to render on the server or hydrate uses `templateNode`.
 *
 * `plain` is set by the compiler where nothing is handed the copy before it is inserted: a
 * `cloneNode`, faster, whose document is the template's until then.
 */
export function template(html: string, plain = false): (at?: TemplatePositions) => Node {
  let root: Node | undefined;
  return (at) => {
    root ??= createTemplate(html).content.firstChild!;
    return stampPositions(copyRoot(root, plain), at);
  };
}

/**
 * A deep copy owned by the page's document. A plain `cloneNode` of template content belongs to
 * the template's inert document until it is inserted: a ref that kept `el.ownerDocument` found no
 * `body`, and a custom element in it stays un-upgraded, so a property set before insertion misses
 * its class. The server renderer has no document and clones.
 */
function copyIntoDocument<T extends Node>(node: T): T {
  const doc = typeof document === 'undefined' ? undefined : document;
  return (doc && node.ownerDocument !== doc ? doc.importNode(node, true) : node.cloneNode(true)) as T;
}

/** The template's root tag with its hydration key: `<div class` to `<div data-hk="3" class`. */
function withKey(html: string, key: string): string {
  return html.replace(/^(\s*<[^\s/>]+)/, `$1 ${HYDRATION_KEY}="${key}"`);
}

/** Line and column per element of a template, flattened, in document order. */
export interface TemplatePositions {
  file: string;
  pos: number[];
}

/**
 * Write each element's own source position onto it.
 *
 * The whole template is one string, so a source map traces every element in it back to the
 * line the root opens at: devtools would name the component and nothing finer. This is the
 * one moment the two line up: the tree holds exactly the elements the compiler listed, in
 * the same order, because holes are filled after this returns.
 *
 * Only reached when the compiler emitted positions, which it does for a dev build.
 */
function stampPositions(node: Node, at?: TemplatePositions): Node {
  if (!(typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment())) return node;
  const root = node as Element;
  if (!at || typeof root?.querySelectorAll !== 'function') return node;
  const all: Element[] = [root, ...root.querySelectorAll('*')];
  for (let i = 0; i < all.length && i * 2 + 1 < at.pos.length; i++) {
    const line = at.pos[i * 2]!;
    if (line) (all[i] as any)[LOC_TAG] = { file: at.file, line, column: at.pos[i * 2 + 1]! };
  }
  return node;
}

/**
 * Evaluate a hole's content with the hydration cursor placed at what the server rendered
 * for *that hole*.
 *
 * Without this, only the hole's top level adopts. `templateNode` moves the cursor past the
 * whole template, the subtree is inert, so there is nothing in it to walk, which leaves
 * the cursor in the wrong place for anything the hole builds internally. A component in a
 * hole would then recreate its own elements: no duplication, but every server node thrown
 * away, which is most of what hydration is for.
 *
 * The markers make the position exact: the content starts immediately after `start`.
 */
export function holeScope<T>(start: Node | null, produce: () => T): T {
  const keys = hydration.active && hydrationKeys();
  return keys && start ? keys.holeScope(start, produce) : produce();
}

/**
 * The closing marker for a hole opened at `start`. In a copy without opening markers `start` is
 * the closing one already, or nothing for a hole that ends its parent (see `freshRoot`).
 *
 * Found by scanning rather than by position: on a fresh clone it is the very next node,
 * but the server's DOM has the rendered content in between, and hydration walks that DOM.
 * Scanning is what makes one set of generated references work in both.
 */
export function holeEnd(start: Node | null): Node | undefined {
  if (!start && !hydration.active) return undefined;
  for (let n: Node | null = start; n; n = n.nextSibling) {
    if (n.nodeType === 8 && (n as Comment).data === 'fx/') return n;
  }
  /* c8 ignore next 2 */
  throw new Error('[fluixi] template hole is missing its closing marker');
}

/**
 * The nodes a hole already contains, for `insert` to reconcile against.
 *
 * On a fresh copy there is nothing, so `insert` builds the content. When hydrating, the
 * server's rendered content sits between them and is handed back: `insertExpression` then
 * reuses those nodes (setting `.data` on a text node rather than creating one), which is what
 * adoption means here.
 *
 * Paired markers are what make this exact: a hole's content is *by definition* the nodes
 * between its own two markers, with no dependence on the hydration cursor's position.
 */
export function holeContent(start: Node | null, end: Node | undefined): Node[] | null {
  if (!start || start === end) return null;
  const nodes: Node[] = [];
  for (let n = start.nextSibling; n && n !== end; n = n.nextSibling) nodes.push(n);
  return nodes;
}

export function cloneTemplate(
  template: HTMLTemplateElement,
  isSVG = false
): DocumentFragment | Element {
  const clone = copyIntoDocument(template.content);
  if (isSVG) return clone.firstChild as Element;
  return clone;
}

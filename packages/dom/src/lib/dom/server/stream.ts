/**
 * Progressive streaming of a server render.
 *
 * The page goes out in parts. The **shell** waits for the work the page cannot start without
 * (work outside every `Suspense` boundary, and work marked critical: a route's data and module),
 * and shows each boundary still waiting as its fallback between `<!--fx-b:ID-->` markers. Each
 * **boundary part** follows when that boundary's content has resolved: the content, the data its
 * resources resolved, and the modules loaded on demand that rendered in it (for their
 * stylesheets). The host writes parts with `formatBoundaryPart`, after the app's mount element,
 * and a small inline runtime moves each content into its markers once its stylesheets have
 * loaded. Hydration runs after the last part, with every boundary in place.
 *
 * Hydration keys are given when an element is created, so a part serialised later keeps the keys
 * the client claims by.
 */
import { createRoot, runWithOwner, getOwner, setBoundaryWrapper, setSuspendObserver, type SuspenseBoundary } from '@fluixi/reactive/signal';
import { getServerNodes } from './host.js';
import { isDevelopment } from '../dev-env.js';
import { bindRequestContext, getRequestContext, type RequestContext } from './request-context.js';

/** One registered boundary of a streamed render. */
interface StreamedBoundary {
  id: string;
  boundary: SuspenseBoundary;
  /** The boundary's output: the fallback while it waits, its content after. */
  output: unknown;
}

/** What a streamed render tracks, on its request context. */
export interface StreamState {
  byBoundary: Map<SuspenseBoundary, StreamedBoundary>;
  byId: Map<string, StreamedBoundary>;
  /** Each suspended read, with the boundary that holds it. */
  holds: Map<Promise<unknown>, SuspenseBoundary | undefined>;
  /** Work the shell waits for whatever boundary it is under. */
  critical: WeakSet<Promise<unknown>>;
  /**
   * The boundary each resource was created under, for work not read yet: a read behind a lazy
   * module that has not loaded has not suspended to its boundary.
   */
  created: WeakMap<Promise<unknown>, SuspenseBoundary | undefined>;
  next: number;
}

export function createStreamState(): StreamState {
  return { byBoundary: new Map(), byId: new Map(), holds: new Map(), critical: new WeakSet(), created: new WeakMap(), next: 0 };
}

let observing = false;
/** Routes suspended reads to the current request's stream, once per process. */
export function observeSuspends(): void {
  if (observing) return;
  observing = true;
  setSuspendObserver((promise, boundary) => {
    getRequestContext()?.stream?.holds.set(promise, boundary);
  });
  setBoundaryWrapper(streamBoundary);
}

const START = 'fx-b:';
const END = '/fx-b:';

/**
 * A `Suspense` boundary's output for the server: between markers when the request streams, so
 * the shell can show its fallback and a later part its content; unchanged otherwise.
 */
export function streamBoundary(boundary: SuspenseBoundary, output: unknown): unknown {
  const stream = getRequestContext()?.stream;
  if (!stream) return output;
  const id = (stream.next++).toString(36);
  const entry = { id, boundary, output };
  stream.byBoundary.set(boundary, entry);
  stream.byId.set(id, entry);
  const nodes = getServerNodes();
  return [nodes.createComment(START + id), output, nodes.createComment(END + id)];
}

/** A part of a streamed page. */
export interface StreamPart {
  /** `shell` first, then one `boundary` part per boundary, in the order they resolve. */
  kind: 'shell' | 'boundary';
  /** The boundary a part fills; none for the shell. */
  id?: string;
  /** Its markup: the shell, or the boundary's content. */
  html: string;
  /** The data its resources resolved, as a JSON block (the shell's under the transport id). */
  data: string;
  /** Modules loaded on demand that rendered in it: the host links their stylesheets. */
  modules: string[];
}

export interface StreamOptions {
  /** How long a boundary may wait before it is left on its fallback. Default 10 s. */
  timeout?: number;
}

/** Markers of the boundaries whose content is already in `html`, removed; the ids still waiting. */
function settleMarkers(html: string, stream: StreamState): { html: string; waiting: string[] } {
  const waiting: string[] = [];
  let out = html;
  for (const id of [...html.matchAll(/<!--fx-b:([0-9a-z]+)-->/g)].map((m) => m[1]!)) {
    const entry = stream.byId.get(id);
    if (entry && !entry.boundary.inFallback()) {
      out = out.replace(`<!--${START}${id}-->`, '').replace(`<!--${END}${id}-->`, '');
    } else waiting.push(id);
  }
  return { html: out, waiting };
}

/** Work the shell waits for: critical, or held by no boundary this render streams. */
function blocksShell(promise: Promise<unknown>, stream: StreamState): boolean {
  if (stream.critical.has(promise)) return true;
  const boundary = stream.holds.get(promise) ?? stream.created.get(promise);
  return !boundary || !stream.byBoundary.has(boundary);
}

/** The pieces `renderToStringAsync` and the streamed render share, passed in by `render.ts`. */
export interface StreamRenderSteps {
  ctx: RequestContext;
  flush: () => Promise<void>;
  serializeNode: (node: unknown) => string;
  /** Data entries not sent yet, as a JSON block with `attrs`. */
  serializeData: (entries: Iterable<[string, unknown]>, attrs: string) => string;
  /** The transport id's attribute, for the shell's block. */
  shellDataAttrs: string;
}

/**
 * Renders `app` in parts, calling `emit` with each: the shell, then each boundary as it
 * resolves. Resolves once the last boundary has gone out, or the rest have timed out.
 */
export async function streamRender(
  app: () => unknown,
  steps: StreamRenderSteps,
  emit: (part: StreamPart) => void,
  options: StreamOptions = {},
): Promise<void> {
  const { ctx, flush, serializeNode, serializeData } = steps;
  const stream = ctx.stream!;
  const timeout = options.timeout ?? 10_000;
  const sentData = new Set<string>();
  const sentModules = new Set<string>();
  const newData = () => {
    const entries = [...ctx.data].filter(([key]) => !sentData.has(key));
    for (const [key] of entries) sentData.add(key);
    return entries;
  };
  const newModules = () => {
    const modules = [...ctx.modules].filter((id) => !sentModules.has(id));
    for (const id of modules) sentModules.add(id);
    return modules;
  };
  // Settled work leaves the pending set; what is still running stays.
  const settled = new WeakSet<Promise<unknown>>();
  // Boundaries whose own work failed: an error boundary around one catches the error and its
  // content renders empty, so the part would blank the fallback. The browser renders them.
  const failed = new WeakMap<SuspenseBoundary, unknown>();
  const track = (promise: Promise<unknown>) =>
    promise.then(
      () => settled.add(promise),
      (error) => {
        settled.add(promise);
        const boundary = stream.holds.get(promise) ?? stream.created.get(promise);
        if (boundary && !failed.has(boundary)) failed.set(boundary, error);
      },
    );
  const drop = () => {
    for (const promise of ctx.pending) if (settled.has(promise)) ctx.pending.delete(promise);
  };

  let tree: unknown;
  let root: ReturnType<typeof getOwner> = null;
  let dispose: () => void = () => {};
  createRoot((d) => {
    dispose = d;
    root = getOwner();
    bindRequestContext(ctx);
    tree = app();
  });
  const probe = () => {
    try {
      runWithOwner(root, () => serializeNode(tree));
    } catch {
      /* a suspended read registers itself */
    }
  };
  try {
    probe();
    // The shell: wait for what blocks it, round by round, as a lazy subtree reveals more.
    for (let round = 0; round < 50; round++) {
      const blocking = [...ctx.pending].filter((promise) => blocksShell(promise, stream));
      if (blocking.length === 0) break;
      await Promise.allSettled(blocking.map(track));
      drop();
      await flush();
      probe();
    }
    const shellHtml = runWithOwner(root, () => serializeNode(tree)) as string;
    const shell = settleMarkers(shellHtml, stream);
    emit({ kind: 'shell', html: shell.html, data: serializeData(newData(), steps.shellDataAttrs), modules: newModules() });

    // Then each boundary, as it resolves, until none waits or time runs out.
    const waiting = new Set(shell.waiting);
    const deadline = Date.now() + timeout;
    while (waiting.size > 0) {
      const left = deadline - Date.now();
      if (left <= 0) break;
      const running = [...ctx.pending];
      if (running.length > 0) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
          Promise.race(running.map(track)),
          new Promise<void>((resolve) => (timer = setTimeout(resolve, left))),
        ]);
        clearTimeout(timer);
        drop();
      }
      await flush();
      probe();
      // A Vue or React component in a boundary's content writes its markup when its own
      // render settles, after the boundary's data: send the boundary once it has.
      const guests = [...ctx.guests].filter((promise) => !settled.has(promise));
      if (guests.length > 0) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
          Promise.allSettled(guests.map(track)),
          new Promise<void>((resolve) => (timer = setTimeout(resolve, Math.max(0, deadline - Date.now())))),
        ]);
        clearTimeout(timer);
        drop();
      }
      let sent = false;
      for (const id of [...waiting]) {
        const entry = stream.byId.get(id)!;
        if (entry.boundary.inFallback()) continue;
        if (failed.has(entry.boundary)) {
          waiting.delete(id);
          console.error(`[fluixi] a streamed Suspense boundary failed to render; the browser renders it:`, failed.get(entry.boundary));
          continue;
        }
        let content: { html: string; waiting: string[] };
        try {
          content = settleMarkers(runWithOwner(root, () => serializeNode(entry.output)) as string, stream);
        } catch (error) {
          // Its content threw (its data failed): the browser renders it, as a boundary past the
          // timeout, and the error boundary around it shows the error there.
          waiting.delete(id);
          console.error(`[fluixi] a streamed Suspense boundary failed to render; the browser renders it:`, error);
          continue;
        }
        waiting.delete(id);
        for (const nested of content.waiting) waiting.add(nested);
        emit({ kind: 'boundary', id, html: content.html, data: serializeData(newData(), 'data-fx-data'), modules: newModules() });
        sent = true;
      }
      // Nothing pending and nothing ready: what is left can no longer resolve.
      if (!sent && ctx.pending.size === 0) break;
    }
    // In development: what the shell showed must not have changed since it went out. Each
    // boundary's range is set aside on both sides, so only the shell's own markup is compared.
    if (isDevelopment()) {
      const outline = (html: string) => html.replace(/<!--fx-b:([0-9a-z]+)-->[\s\S]*?<!--\/fx-b:\1-->/g, '<!--fx-b:$1-->');
      const now = runWithOwner(root, () => serializeNode(tree)) as string;
      if (outline(now) !== outline(shellHtml)) {
        console.warn(
          '[fluixi] stream: markup the shell sent changed after it went out, so the page and the render disagree. ' +
            'Shell content (outside a Suspense boundary) read data a boundary loaded later; mark that data critical ({ critical: true }) so the shell waits for it.',
        );
      }
    }
  } finally {
    dispose();
  }
}

/**
 * The inline runtime the first boundary part carries: `$fx.s(id)` moves the boundary's content
 * from its hidden container into its markers, once the stylesheets the part linked for it have
 * loaded (or failed), and removes the markers, so the page is what a whole render would be.
 */
export const SWAP_RUNTIME =
  "(function(){var w=window;if(w.$fx&&w.$fx.s)return;w.$fx=w.$fx||{};w.$fx.s=function(id){" +
  "var d=document.getElementById('fx-b:'+id);if(!d)return;" +
  "var go=function(){var s=null,e=null,t=document.createTreeWalker(document.body,128),c;" +
  "while((c=t.nextNode())){if(c.data==='fx-b:'+id)s=c;else if(c.data==='/fx-b:'+id){e=c;break}}" +
  "if(!s||!e)return;var p=s.parentNode;while(s.nextSibling&&s.nextSibling!==e)p.removeChild(s.nextSibling);" +
  "while(d.firstChild)p.insertBefore(d.firstChild,e);p.removeChild(s);p.removeChild(e);d.parentNode.removeChild(d)};" +
  "var ls=document.querySelectorAll('link[data-fx-b=\"'+id+'\"]'),n=0;" +
  "var done=function(){if(--n===0)go()};" +
  "for(var i=0;i<ls.length;i++){if(!ls[i].sheet){n++;ls[i].addEventListener('load',done);ls[i].addEventListener('error',done)}}" +
  "if(n===0)go()}})();";

const escapeAttr = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** Where the shell ends in a streamed body: the host closes the app's mount element there. */
export const SHELL_END = '<!--fx-shell-end-->';

const BOUNDARY_MODULES = /<!--fx-bm:([0-9a-z]+):([^>]*?)-->/g;

/** The link for each stylesheet a boundary part needs, marked with the boundary it holds back. */
function boundaryLinks(id: string, hrefs: readonly string[]): string {
  return hrefs.map((href) => `<link rel="stylesheet" href="${escapeAttr(href)}" data-fx-b="${escapeAttr(id)}">`).join('');
}

/**
 * A boundary part as the page writes it, after the mount element: its stylesheets, its content
 * hidden, its data, and the swap. `first` adds the runtime. `nonce` goes on every inline script.
 * Without `stylesheets`, the part's modules stay as a marker for the host to turn into links
 * (`linkBoundaryModules`): only the host knows where their stylesheets were built.
 */
export function formatBoundaryPart(part: StreamPart, options: { stylesheets?: readonly string[]; first?: boolean; nonce?: string } = {}): string {
  const nonce = options.nonce ? ` nonce="${escapeAttr(options.nonce)}"` : '';
  const id = escapeAttr(part.id ?? '');
  const links = options.stylesheets
    ? boundaryLinks(part.id ?? '', options.stylesheets)
    : part.modules.length
      ? `<!--fx-bm:${part.id}:${encodeURIComponent(JSON.stringify(part.modules))}-->`
      : '';
  const runtime = options.first ? `<script${nonce}>${SWAP_RUNTIME}</script>` : '';
  const data = part.data && nonce ? part.data.replace('<script ', `<script${nonce} `) : part.data;
  return `${runtime}${links}<div hidden id="fx-b:${id}">${part.html}</div>${data}<script${nonce}>$fx.s(${JSON.stringify(part.id ?? '')})</script>`;
}

/** The attribute of a block naming the modules loaded on demand that rendered, read by the client. */
export const MODULES_ATTR = 'data-fx-modules';

/**
 * The modules loaded on demand that rendered, as a JSON block: the client loads their lazy
 * components before it hydrates, so they adopt the server's markup instead of suspending.
 */
export function modulesBlock(modules: readonly string[]): string {
  return modules.length ? `<script type="application/json" ${MODULES_ATTR}>${JSON.stringify(modules).replace(/</g, '\\u003c')}</script>` : '';
}

/** Each boundary's modules marker in `html`, replaced with the links `hrefs` gives for them. */
export function linkBoundaryModules(html: string, hrefs: (modules: string[]) => readonly string[]): string {
  return html.replace(BOUNDARY_MODULES, (_match, id: string, list: string) => {
    let modules: string[] = [];
    try {
      const parsed = JSON.parse(decodeURIComponent(list)) as unknown;
      if (Array.isArray(parsed)) modules = parsed.filter((m): m is string => typeof m === 'string');
    } catch {
      /* no links */
    }
    return boundaryLinks(id, hrefs(modules)) + modulesBlock(modules);
  });
}

/** How a request streams, set by the host that answers it. */
export interface StreamedRequest extends StreamOptions {
  /** Put on every inline script the stream writes (a Content Security Policy's nonce). */
  nonce?: string;
}

const streamed: WeakMap<object, StreamedRequest> = ((globalThis as Record<symbol, unknown>)[
  Symbol.for('fluixi.streamedRequests')
] ??= new WeakMap<object, StreamedRequest>()) as WeakMap<object, StreamedRequest>;

/** Marks `request` to be rendered in parts; a body stream rendered for it then streams. */
export function markStreamed(request: object, options: StreamedRequest = {}): void {
  streamed.set(request, options);
}

/** How `request`, or the request the host is answering, streams; nothing when it does not. */
export function streamedRequest(request?: object): StreamedRequest | undefined {
  const target = request ?? (globalThis as Record<symbol, { getStore(): object | undefined } | undefined>)[Symbol.for('fluixi.platformRequest')]?.getStore();
  return target ? streamed.get(target) : undefined;
}

import { createServer as createHttp } from 'node:http';
import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { createRequire } from 'node:module';
import { appAliases } from '../tsconfig-paths.js';
import { SERVER_BUNDLED } from '../adapter.js';
import type { FluixiConfig, ResolvedConfig } from '../config.js';
import { takeResponseStatus } from '@fluixi/dom';
import { setDeclaredPublicKeys } from '../env.js';
import { clientEntryFile, resolveConfig } from '../config.js';
import { DOCUMENT_VMOD } from '../document-plugin.js';
import { injectAppAndHead, splitTemplate, installCrashGuards, fluixiPlugins, guardHandler, loadServerEnv, SERVER_FNS_VMOD } from '../internal.js';
import { toNodeHandler, streamDocument, exitOnListenError, withResponseHeaders, type FetchHandler } from '../handler.js';
import { composeMiddleware, normalizeMiddleware } from '../middleware.js';
import { isApiPath, API_VIRTUAL_MODULE } from '../api.js';
import { devReady } from '../ui.js';
import { APP_VMOD, ELEMENT_HYDRATION, findAppConfig, hasAppConfig } from '../app-plugin.js';
import { answerRequest, withPlatformRequest } from '../platform-request.js';
import { answerFormAction, isFormAction } from '../form-action.js';
import { notFoundJson } from '../handler-core.js';
import { devWorker } from '../dev-worker.js';
import { devServerHooks } from '../dev-server-hooks.js';
import { requestedStylesheets, type StylesheetsModule } from '../stylesheets-runtime.js';
import { extractModulesMarker, linkBoundaryModules, markStreamed, modulesBlock } from '@fluixi/dom/server';
import { streamOptions } from '../handler-core.js';

const STYLE_FILE = /\.(css|scss|sass|less|styl|stylus|pcss|postcss)(\?|$)/;

/**
 * Stylesheets the SSR render pulled in, walked from the server entry.
 *
 * Without these, dev serves a fully rendered page with no CSS at all and the styles
 * arrive with the client bundle: a flash of unstyled content on every load, in the one
 * environment you look at most. The build has no such gap: Vite emits real `<link>`s.
 *
 * Dev serves a `.css` URL as a JS module that injects a style tag, so `?direct` is what
 * asks for the stylesheet itself.
 */
async function renderedStyles(vite: any, entry: string | readonly string[]): Promise<string[]> {
  const seen = new Set<string>();
  const found: string[] = [];

  const visit = (mod: any): void => {
    if (!mod || seen.has(mod.url)) return;
    seen.add(mod.url);
    if (STYLE_FILE.test(mod.url)) found.push(mod.url);
    for (const dep of mod.importedModules ?? []) visit(dep);
  };

  try {
    for (const from of typeof entry === 'string' ? [entry] : entry) visit(await vite.moduleGraph.getModuleByUrl('/' + from, true));
  } catch {
    // A graph we can't read is not worth failing a dev request over; the page still
    // works, it just flashes the way it did before.
    return [];
  }
  return found;
}

/**
 * The module URLs of the stylesheets the server entry asks for on this request (its `stylesheets`
 * hook), resolved as the browser's own import of them would be: inlined with the others, so the
 * page has them before the body renders, the way a build links them.
 */
async function requestedStyles(vite: any, root: string, mod: StylesheetsModule, request: Request): Promise<string[]> {
  const asked = requestedStylesheets(mod, request);
  if (asked.length === 0) return [];
  const client = vite.environments?.client;
  const urls: string[] = [];
  for (const specifier of asked) {
    const resolved = await client?.pluginContainer.resolveId(specifier, resolve(root, 'index.html'));
    if (!resolved?.id) {
      console.warn(`[fluixi] stylesheets(): the dev server cannot resolve ${specifier}.`);
      continue;
    }
    const file = resolved.id.split('?')[0]!;
    urls.push(file.startsWith(root + sep) ? file.slice(root.length).replace(/\\/g, '/') : `/@fs${file}`);
  }
  return urls;
}

/**
 * One stylesheet as the client will apply it: the CSS out of the module Vite serves the browser
 * for a plain import, and the id Vite's client keys its style tags by.
 *
 * Not `?direct`: plugins that transform CSS (`@fluixi-css/vite` among them) skip query imports, so
 * that URL served the raw source. The browser dropped what it could not read (`@theme`, `@source`),
 * and the first paint showed the library defaults until the client's processed copy replaced
 * them: a flash of the wrong colours on every dev load.
 */
async function clientStyle(vite: any, url: string): Promise<{ id: string; css: string } | null> {
  try {
    const result = await vite.transformRequest(url);
    const code: string = result?.code ?? '';
    const id = /const __vite__id = ("(?:[^"\\]|\\.)*")/.exec(code)?.[1];
    const css = /const __vite__css = ("(?:[^"\\]|\\.)*")/.exec(code)?.[1];
    return id && css ? { id: JSON.parse(id), css: JSON.parse(css) } : null;
  } catch {
    return null;
  }
}

const unique = (urls: readonly string[]) => [...new Set(urls)];

const escapeAttr = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/**
 * Put the stylesheets in <head>, before anything the render already put there. Each goes in a
 * `<style data-vite-dev-id>` with the processed CSS; Vite's client adopts tags with its ids, so
 * the page keeps one copy and hot updates still land. One it cannot read falls back to a link.
 */
async function injectStyles(vite: any, html: string, urls: readonly string[]): Promise<string> {
  if (urls.length === 0) return html;
  const tags = await Promise.all(
    urls.map(async (url) => {
      const style = await clientStyle(vite, url);
      // Once per page: a stylesheet the page already has (inlined before, from another list) is not added again.
      if (style && html.includes(`data-vite-dev-id="${escapeAttr(style.id)}"`)) return '';
      if (style) return `<style type="text/css" data-vite-dev-id="${escapeAttr(style.id)}">${style.css.replace(/<\/style/gi, '<\\/style')}</style>`;
      return `<link rel="stylesheet" href="${url}${url.includes('?') ? '&' : '?'}direct">`;
    }),
  );
  const added = tags.filter(Boolean);
  if (added.length === 0) return html;
  return html.includes('</head>') ? html.replace('</head>', `  ${added.join('\n    ')}\n  </head>`) : html;
}

/**
 * Dev server: Vite in middleware mode compiles the app on the fly; the server
 * entry renders the shell per request, injected into the template; the client
 * entry hydrates. Generalizes the hand-rolled server.mjs pattern.
 */
export async function dev(config: FluixiConfig = {}): Promise<void> {
  const startedAt = Date.now();
  const cfg = resolveConfig(config);
  installCrashGuards();
  await loadServerEnv(cfg.root, 'development'); // .env → process.env (server-only secrets)
  // A published install loads @fluixi/start/env outside Vite's transform, where the build-time
  // define never applies: tell it which names are public, so a server render reads no more.
  setDeclaredPublicKeys(cfg.env?.public ?? []);

  // Said here too, so the mistake is caught while writing rather than at a deploy.
  const { findExposedSecrets } = await import('../env-guard.js');
  for (const { name, file } of findExposedSecrets(cfg.root)) {
    console.warn(
      `[fluixi] ${name} in ${file} carries the VITE_ prefix, so its value is inlined into the browser bundle. Drop the prefix and read it from process.env in server code.`,
    );
  }

  const { createServer } = await import('vite');
  // An API-only app has no page and so no template.
  const templateFile = resolve(cfg.root, cfg.template);
  if (cfg.document && !cfg.apiOnly && existsSync(templateFile)) {
    console.warn(`[fluixi] ${cfg.document} renders the page, so ${cfg.template} is not used. Delete it, or set document: null in fluixi.config to keep it.`);
  }
  // A document component renders the page per request: it needs no index.html beside it.
  const template = cfg.apiOnly || (cfg.document && !existsSync(templateFile)) ? '' : readFileSync(templateFile, 'utf-8');

  // Create the HTTP server FIRST so Vite's HMR WebSocket attaches to it instead of
  // opening its own port (which, if held by a zombie, loops "[vite] server
  // connection lost" → reload forever). Sharing one port avoids that.
  let vite: any;
  // App render → a runtime-neutral fetch handler. In dev, "render" is Vite
  // ssrLoadModule + transformIndexHtml; the same handler shape powers prod + adapters.
  // If the entry exports `renderStream`, stream: transform+split the template, flush
  // the head, pipe the body stream, then the tail. guardHandler maps pre-flush errors
  // (a streaming error after the head is out can only truncate the response).
  // Cookies the render set (appendResponseHeader) join whatever Response comes back.
  const withHeaders = (fn: FetchHandler): FetchHandler => async (request) => withResponseHeaders(request, await fn(request));
  const renderDocumentIn = async (server: any, request: Request): Promise<string> => {
    const { Document, renderDocument } = await server.ssrLoadModule(DOCUMENT_VMOD);
    return renderDocument(Document, {
      request,
      mountId: cfg.mountId,
      assets: { scripts: ['/' + clientEntryFile(cfg)], styles: [], preloads: [] },
      file: cfg.document,
    });
  };
  const renderHandler: FetchHandler = guardHandler(withHeaders(async (request) => {
    const url = new URL(request.url);
    const path = url.pathname + url.search;
    // Server-function RPC: auto-wired. Load the registry vmod (registers every "use server"
    // fn + wires the request-context runner + re-exports the dispatcher) and route /_server
    // through it: no need for the app's entry-server to re-export anything.
    if (url.pathname === '/_server') {
      const sf = await vite.ssrLoadModule(SERVER_FNS_VMOD);
      if (sf.isServerFnRequest(request)) return sf.handleServerFn(request);
    }
    // File-based API routes (src/api/** → /api/*), auto-wired, no entry change needed.
    if (isApiPath(url.pathname)) {
      const api = await vite.ssrLoadModule(API_VIRTUAL_MODULE);
      if (api.isApiRequest(request)) return api.handleApiRequest(request);
    }
    if (cfg.apiOnly) return notFoundJson(request);
    // SPA mode: serve the static shell; the client entry renders. The server still ran
    // (server functions above + middleware below), there's just no SSR render pass.
    if (!cfg.ssr) {
      // An SPA's document has no server entry to come through: it is loaded on its own.
      const shell = cfg.document ? await renderDocumentIn(vite, request) : template;
      const html = await vite.transformIndexHtml(path, shell);
      return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
    }
    const mod = await vite.ssrLoadModule('/' + cfg.serverEntry);
    // The document component, rendered for this request, or index.html. In dev the page loads
    // the entry's source; Vite's client and the styles are added below, as for index.html.
    const page =
      cfg.document && mod.__fluixiDocument && mod.__fluixiRenderDocument
        ? mod.__fluixiRenderDocument(mod.__fluixiDocument, {
            request,
            mountId: cfg.mountId,
            assets: { scripts: ['/' + clientEntryFile(cfg)], styles: [], preloads: [] },
            file: cfg.document,
          })
        : template;
    if (typeof mod.renderStream === 'function') {
      const shell = await vite.transformIndexHtml(
        path,
        await injectStyles(vite, page, unique([...(await renderedStyles(vite, cfg.serverEntry)), ...(await requestedStyles(vite, cfg.root, mod, request))])),
      );
      const { head, tail } = splitTemplate(shell, cfg.mountId);
      // The lazy components that rendered bring their modules' CSS, found once the render is done.
      const finishHead = async (lifted: string, modules: string[]) =>
        modules.length
          ? (await injectStyles(vite, lifted, await renderedStyles(vite, modules))).replace('</head>', () => `${modulesBlock(modules)}</head>`)
          : lifted;
      if (cfg.stream) markStreamed(request, streamOptions(cfg.stream, request));
      // A boundary part's lazy CSS, served by the dev server as plain stylesheets.
      const finishPart = async (html: string) => {
        if (!html.includes('<!--fx-bm:')) return html;
        const found = new Map<string, string[]>();
        for (const m of html.matchAll(/<!--fx-bm:[0-9a-z]+:([^>]*?)-->/g)) {
          const modules = JSON.parse(decodeURIComponent(m[1]!)) as string[];
          found.set(m[1]!, (await renderedStyles(vite, modules)).map((url) => `${url}${url.includes('?') ? '&' : '?'}direct`));
        }
        return linkBoundaryModules(html, (modules) => found.get(encodeURIComponent(JSON.stringify(modules))) ?? []);
      };
      return await streamDocument(head, await withPlatformRequest(request, () => mod.renderStream(path, request)), tail, request, finishHead, finishPart);
    }
    const render = mod.render ?? mod.default;
    const rendered = extractModulesMarker(await withPlatformRequest(request, () => render(path, request))); // sync or async; request enables the locals bridge
    const appHtml = rendered.body;
    // injectAppAndHead (not injectApp): lift the @fluixi/head marker renderRequestAsync prepends to
    // the body into <head> + <html>, exactly like the prod adapter/prerender. Plain injectApp left
    // the `<!--fh:...-->` marker as the mount root's first child, which stranded the hydration cursor
    // (whole tree rebuilt → duplicated) AND skipped dev SEO. No marker → identical to injectApp.
    const styled = await injectStyles(
      vite,
      injectAppAndHead(page, appHtml, cfg.mountId),
      unique([
        ...(await renderedStyles(vite, cfg.serverEntry)),
        ...(await renderedStyles(vite, rendered.modules)),
        ...(await requestedStyles(vite, cfg.root, mod, request)),
      ]),
    );
    const html = await vite.transformIndexHtml(path, styled);
    return new Response(html, { status: takeResponseStatus(request) ?? 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }), (e) => vite.ssrFixStacktrace?.(e));

  // Optional request middleware. Loaded per request via ssrLoadModule so edits hot-
  // reload (no server restart); guardHandler turns a middleware throw into a 500.
  //
  // The app config loads first on every request, not only through the server entry: an
  // API route or server function never imports that entry here, so without this the first
  // `/api` call after a restart would find no providers.
  // A form posted before JavaScript ran: the action runs, then the page renders with it.
  const pageHandler = renderHandler;
  const formAware: FetchHandler =
    cfg.ssr && !cfg.apiOnly
      ? (request) => (isFormAction(request) ? answerFormAction(request, pageHandler) : pageHandler(request))
      : pageHandler;

  const hasMiddleware = existsSync(resolve(cfg.root, cfg.middleware));
  const hasApp = hasAppConfig(findAppConfig(cfg.root));
  const chained: FetchHandler =
    hasMiddleware || hasApp
      ? guardHandler(async (request) => {
          const app = hasApp ? await vite.ssrLoadModule(APP_VMOD) : null;
          const mwMod = hasMiddleware ? await vite.ssrLoadModule('/' + cfg.middleware) : null;
          const chain = [...normalizeMiddleware(app?.middleware), ...normalizeMiddleware(mwMod)];
          return composeMiddleware(chain, formAware)(request);
        }, (e) => vite.ssrFixStacktrace?.(e))
      : formAware;
  // One scope per request, as in production, so middleware shares the request's injector.
  const handler: FetchHandler = (request) => answerRequest(request, () => chained(request));
  const nodeHandler = toNodeHandler(handler, { trustProxy: cfg.trustProxy });
  const http = createHttp((req, res) => {
    // API calls go straight to the handler: Vite has nothing to serve under /api, and its CORS
    // would answer their preflights before the app's middleware sees them.
    if (isApiPath((req.url ?? '/').split('?')[0]!)) return void nodeHandler(req, res);
    // Vite middleware first (static assets + HMR), then our handler for app routes.
    vite.middlewares(req, res, () => nodeHandler(req, res));
  });

  vite = await createServer({
    root: cfg.root,
    plugins: await fluixiPlugins(cfg), // file routing + JSX/SSR transform (fluixi)
    server: { middlewareMode: true, hmr: { server: http } },
    appType: 'custom',
    // No browser code to pre-bundle in an API: without this Vite searches for an entry and warns.
    ...(cfg.apiOnly ? { optimizeDeps: { noDiscovery: true, include: [] } } : { optimizeDeps: devOptimizeDeps(cfg) }),
    // `@fluixi/core` always goes through vite rather than being externalized.
    // `@fluixi/core/routes` is served by fluixiRoutesPlugin, and an externalized
    // dependency is imported by node directly, so no plugin ever sees the specifier and
    // the app gets the "did not replace it" stub instead of its route tree. A workspace
    // app hides this by resolving the package to source. `@fluixi/start` goes with it: its
    // `router` re-exports `@fluixi/core/router`, and imported by node it brought a second
    // router whose `useRouteData` could not see the routes' data, so pages rendered on the
    // server without it.
    ssr: { noExternal: [...SERVER_BUNDLED, ...cfg.ssrNoExternal] },
    // The app's tsconfig paths, so an import the type checker accepts is one the
    // bundler can resolve. Without this the two disagree and the build fails on an
    // alias that typechecked cleanly.
    resolve: { alias: appAliases(cfg.root) },
  });

  exitOnListenError(http, cfg.port);
  http.listen(cfg.port, () => devReady({ port: cfg.port, startedAt }));

  if (cfg.worker.dev && existsSync(resolve(cfg.root, cfg.jobs))) devWorker(vite, cfg);
  if (existsSync(resolve(cfg.root, cfg.server))) {
    const hooks = devServerHooks(vite, cfg, http);
    let stopping = false;
    const stop = () => {
      if (stopping) process.exit(1);
      stopping = true;
      void hooks.stop().finally(() => process.exit(0));
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  }
}

/**
 * Imports the framework adds while transforming, which Vite's scanner, reading files before the
 * transforms, cannot see: the JSX runtime, the `$` intrinsics, hot reload, the route tree's
 * `lazy`, storage, server function calls, and the element hydration this plugin puts in the client entry. Found late,
 * each made Vite reload the first page.
 */
const CLIENT_INJECTED = [
  '@fluixi/dom',
  '@fluixi/dom/hot',
  '@fluixi/reactive',
  '@fluixi/reactive/signal',
  '@fluixi/reactive/store',
  '@fluixi/reactive/query',
  '@fluixi/core',
  '@fluixi/core/router',
  '@fluixi/core/storage',
  // What a `"use server"` function calls in the browser: the compiler imports it into the stub.
  '@fluixi/start/server-fn',
  ELEMENT_HYDRATION,
] as const;

/**
 * What Vite pre-bundles before the first page. Its scanner starts from `index.html` and follows
 * static imports, and routes are lazy imports of a plugin virtual: a dependency first imported by
 * a route was found only when that route was opened, and Vite then reloaded the whole page to
 * add it. The route files are scanned up front instead, and the imports the framework adds while
 * transforming, which the scanner cannot read, are named outright when installed.
 */
export function devOptimizeDeps(
  cfg: Pick<ResolvedConfig, 'root' | 'clientEntry' | 'routesDir'>,
  prebundled: (id: string) => boolean = (id) => {
    try {
      return realpathSync(createRequire(resolve(cfg.root, 'package.json')).resolve(id)).includes(`${sep}node_modules${sep}`);
    } catch {
      return false;
    }
  },
): { entries: string[]; include: string[] } {
  // Only what Vite pre-bundles anyway: installed, not linked. Linked from a workspace, Vite
  // serves a package from source, and naming one of its subpaths here bundled a second copy of
  // its runtime (no element rendered). Not installed, nothing imports it.
  const include = CLIENT_INJECTED.filter((id) => prebundled(id));
  return {
    entries: [
      // The entry as start resolves it: the configured name may lack the file's real extension.
      clientEntryFile(cfg),
      // Setting `entries` replaces Vite's default scan of the HTML, so it is kept when there is one.
      ...(existsSync(resolve(cfg.root, 'index.html')) ? ['index.html'] : []),
      `${cfg.routesDir}/**/*.{ts,tsx,js,jsx}`,
      `!${cfg.routesDir}/**/*.{spec,test}.*`,
    ],
    include,
  };
}

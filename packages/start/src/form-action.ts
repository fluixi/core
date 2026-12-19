/**
 * A form posted before JavaScript has run. `ActionForm` and `@fluixi-ui/form` post to the page
 * itself with `?_action=<name>`: the action runs here, inside the request, and the page is
 * rendered with its submission, which also goes into the page data so hydration starts from it.
 *
 * Talks to the router through `globalThis` only (the action registry, the request-context
 * runner), as a server bundle carries its own copy of the router.
 */
import { getRequestLocals } from '@fluixi/server';
import { withResponseHeaders } from './respond.js';

const ACTION_PARAM = '_action';
const ACTION_ARGS_PARAM = '_args';
const POSTED_SUBMISSION = '__fx_action';
const REDIRECT = Symbol.for('fluixi.routeRedirect');

type RegisteredAction = { fn: (...args: unknown[]) => unknown };
type ContextRunner = (request: Request, run: () => unknown) => { result: Promise<unknown>; responseHeaders?: Record<string, string> };

const actions = (): Map<string, RegisteredAction> | undefined =>
  (globalThis as Record<symbol, unknown>)[Symbol.for('fluixi.actions')] as Map<string, RegisteredAction> | undefined;

const contextRunner = (): ContextRunner | null =>
  ((globalThis as Record<symbol, unknown>)[Symbol.for('fluixi.serverFnContextRunner')] as { current: ContextRunner | null } | undefined)
    ?.current ?? null;

/** True for a form posted to a page with an action name: what `answerFormAction` handles. */
export function isFormAction(request: Request): boolean {
  if (request.method !== 'POST') return false;
  if (!new URL(request.url).searchParams.has(ACTION_PARAM)) return false;
  const type = request.headers.get('content-type') ?? '';
  return type.startsWith('application/x-www-form-urlencoded') || type.startsWith('multipart/form-data');
}

/**
 * A form can be posted from any site, with the visitor's cookies: only one this site's own page
 * sent is run. Browsers send `Origin` with a form post; without it, `Sec-Fetch-Site` decides.
 */
function sameSite(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      return new URL(origin).host === new URL(request.url).host;
    } catch {
      return false;
    }
  }
  return request.headers.get('sec-fetch-site') === 'same-origin';
}

/** The fields as `ActionForm` sends them from the browser: one value per name, the last one. */
async function fields(request: Request): Promise<Record<string, FormDataEntryValue>> {
  const data: Record<string, FormDataEntryValue> = {};
  (await request.formData()).forEach((value, key) => {
    data[key] = value;
  });
  return data;
}

/** What the page shows of a failed action: a refusal's own status and code, a fault's message in development only. */
function failure(error: unknown, production: boolean): { message: string; status: number; code?: string } {
  const e = error as { status?: unknown; code?: unknown; message?: unknown } | null;
  if (e && typeof e.status === 'number' && e.status >= 400 && e.status < 500) {
    const code = typeof e.code === 'string' ? e.code : undefined;
    return { message: typeof e.message === 'string' ? e.message : (code ?? 'refused'), status: e.status, ...(code ? { code } : {}) };
  }
  if (production) console.error(error);
  return { message: production ? 'Internal Server Error' : String(e?.message ?? error), status: 500 };
}

/** A redirect target that stays on this site, or undefined. */
function localTarget(to: unknown): string | undefined {
  return typeof to === 'string' && to.startsWith('/') && !to.startsWith('//') && !to.startsWith('/\\') ? to : undefined;
}

const text = (body: string, status: number): Response =>
  new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

/**
 * Run the posted action and render the page with its submission. `renderPage` renders a page
 * request; it is called with a GET request for the same address, carrying the posted request's
 * headers and locals.
 */
export async function answerFormAction(
  request: Request,
  renderPage: (request: Request) => Promise<Response>,
  options: { production?: boolean } = {},
): Promise<Response> {
  const production = options.production ?? false;
  if (!sameSite(request)) return text('forbidden', 403);

  const url = new URL(request.url);
  const name = url.searchParams.get(ACTION_PARAM)!;
  const boundParam = url.searchParams.get(ACTION_ARGS_PARAM);
  url.searchParams.delete(ACTION_PARAM);
  url.searchParams.delete(ACTION_ARGS_PARAM);

  const pageRequest = (): Request => {
    const page = new Request(url, { method: 'GET', headers: request.headers });
    Object.assign(getRequestLocals(page), getRequestLocals(request));
    return page;
  };

  // An action is registered when its module loads, which for a lazy route is its first render.
  let action = actions()?.get(name);
  if (!action) {
    await (await renderPage(pageRequest())).body?.cancel();
    action = actions()?.get(name);
  }
  if (!action) return text(`unknown action: ${name}`, 404);

  let args: unknown[];
  try {
    const posted = await fields(request);
    args = boundParam === null ? [posted] : [JSON.parse(boundParam), posted];
  } catch {
    return text('bad request', 400);
  }
  // What the page shows as the submission's input. It travels in the page data as JSON, so
  // uploaded files stay with the action and only their absence shows.
  const strings = (value: unknown): unknown =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).filter(([, v]) => typeof v === 'string'))
      : value;
  const input = args.length > 1 ? [args[0], strings(args[1])] : strings(args[0]);

  const runner = contextRunner();
  const ran = runner ? runner(request, () => action!.fn(...args)) : { result: Promise.resolve().then(() => action!.fn(...args)) };
  const headers = new Headers();
  let posted: Record<string, unknown>;
  let status = 200;
  try {
    posted = { name, input, result: await ran.result };
  } catch (error) {
    const e = error as Record<symbol, unknown> & { to?: unknown; status?: unknown };
    if (e && e[REDIRECT] === true) {
      const to = localTarget(e.to);
      if (to) {
        for (const [key, value] of Object.entries(ran.responseHeaders ?? {})) headers.append(key, value);
        headers.set('location', to);
        return new Response(null, { status: typeof e.status === 'number' ? e.status : 303, headers });
      }
    }
    const failed = failure(error, production);
    status = failed.status;
    posted = { name, input, error: failed };
  }
  for (const [key, value] of Object.entries(ran.responseHeaders ?? {})) headers.append(key, value);

  const page = pageRequest();
  getRequestLocals(page)[POSTED_SUBMISSION] = posted;
  const rendered = withResponseHeaders(page, await renderPage(page));
  const answer = new Headers(rendered.headers);
  headers.forEach((value, key) => answer.append(key, value));
  return new Response(rendered.body, { status: rendered.status === 200 ? status : rendered.status, headers: answer });
}

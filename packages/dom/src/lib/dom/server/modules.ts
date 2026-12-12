/**
 * Modules loaded on demand that rendered on the server, carried out of the render to the host,
 * which links their stylesheets in the head: a lazy component's CSS is in its own chunk, and a
 * page the server rendered with that component needs it from the first paint.
 *
 * The render records each module's id (tagged by the host's server build) in the request; the
 * rendered HTML starts with an inert marker listing them, as the head marker carries `seo()`. A
 * host that does not read it leaves an invisible comment, which the client drops.
 */
import { getRequestContext } from './request-context.js';

const MARKER = /<!--fx-m:([^>]*?)-->/;

/** Records that the module `id` rendered in the current request. No request, no record. */
export function collectModule(id: string): void {
  getRequestContext()?.modules.add(id);
}

/** The marker for `ids`, or nothing when there are none. */
export function encodeModulesMarker(ids: Iterable<string>): string {
  const list = [...ids];
  return list.length ? `<!--fx-m:${encodeURIComponent(JSON.stringify(list))}-->` : '';
}

/** The module ids in `html`'s marker, and `html` without it. */
export function extractModulesMarker(html: string): { modules: string[]; body: string } {
  const m = MARKER.exec(html);
  if (!m) return { modules: [], body: html };
  let modules: string[] = [];
  try {
    const parsed = JSON.parse(decodeURIComponent(m[1]!)) as unknown;
    if (Array.isArray(parsed)) modules = parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    // A marker that does not parse links nothing; the page still goes out.
  }
  return { modules, body: html.slice(0, m.index) + html.slice(m.index + m[0].length) };
}

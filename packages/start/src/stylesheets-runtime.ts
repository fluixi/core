/**
 * The part of on-demand stylesheets a request handler needs, with no file system and no build
 * tools, so it runs on any platform: which names a request asks for, their files, and handing
 * the list to the app's copy of `@fluixi/core`. See `stylesheets.ts`.
 *
 * @module
 */

/** Each stylesheet loaded on demand, as imported, with the URLs of the files it was built into. */
export type StylesheetsManifest = Record<string, string[]>;

/** What the server entry re-exports: `setStylesheetUrls` of the copy of `@fluixi/core` it bundles. */
export const SET_STYLESHEET_URLS_EXPORT = '__fluixiSetStylesheetUrls';

/** The server entry's part in this: its own hook, and the export the plugin below adds. */
export interface StylesheetsModule {
  /** The stylesheets a request's page links up front, as code imports them. */
  stylesheets?: (request: Request) => readonly string[] | undefined;
  [SET_STYLESHEET_URLS_EXPORT]?: (urls: ((specifier: string) => readonly string[]) | null) => void;
}

/** The names the server entry asks for on this request; none without a hook, or when it throws. */
export function requestedStylesheets(mod: StylesheetsModule, request: Request): readonly string[] {
  if (typeof mod.stylesheets !== 'function') return [];
  try {
    return mod.stylesheets(request) ?? [];
  } catch (error) {
    // A page without its skin still works; a page that fails to render does not.
    console.error('[fluixi] stylesheets() threw; the page goes out without them.', error);
    return [];
  }
}

/** The files a request's page links up front, from the built list. */
export function stylesheetFiles(list: StylesheetsManifest | null, mod: StylesheetsModule, request: Request): string[] {
  if (!list) return [];
  return [...new Set(requestedStylesheets(mod, request).flatMap((specifier) => list[specifier] ?? []))];
}

/** Hands the built list to the app's copy of `@fluixi/core`, through its server entry. */
export function shareStylesheets(mod: StylesheetsModule, list: StylesheetsManifest | null): void {
  mod[SET_STYLESHEET_URLS_EXPORT]?.(list ? (specifier) => list[specifier] ?? [] : null);
}

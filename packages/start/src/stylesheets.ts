/**
 * Stylesheets loaded on demand (a skin, a large feature's CSS), in the page from its first paint.
 *
 * The browser build lists each one, by the name code imports it with, with the files it was
 * built into: `stylesheets.json` next to the assets (`stylesheets()` of `@fluixi/vite-plugin`).
 * A page links the ones its request needs before the body renders, so a streamed head has them
 * too: the server entry names them, from the request alone,
 *
 * ```ts
 * export function stylesheets(request: Request): string[] {
 *   return [skinFor(request).stylesheet];
 * }
 * ```
 *
 * and the handler links their files. The app's copy of `@fluixi/core` learns where they are,
 * through the server entry, for a before-paint script that links what the server could not know
 * (`createTheme`'s, on a prerendered page or a single-page app).
 *
 * @module
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SET_STYLESHEET_URLS_EXPORT, type StylesheetsManifest } from './stylesheets-runtime.js';

export * from './stylesheets-runtime.js';

/** The built list, or null for a build without one (no stylesheet loaded on demand, or older). */
export function readStylesheets(clientDir: string): StylesheetsManifest | null {
  const file = resolve(clientDir, 'stylesheets.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as StylesheetsManifest) : null;
}

const SOURCE = /\.[cm]?[jt]sx?$/;
const stripExt = (file: string) => file.replace(/\?.*$/, '').replace(SOURCE, '');

/**
 * The server entry re-exports `setStylesheetUrls` from the copy of `@fluixi/core` it bundles, so
 * the handler reaches the app's own; the browser build lists the stylesheets loaded on demand.
 */
export async function stylesheetsVitePlugins(cfg: { root: string; serverEntry: string }): Promise<unknown[]> {
  const { stylesheets } = await import('@fluixi/vite-plugin');
  const serverEntry = stripExt(resolve(cfg.root, cfg.serverEntry));
  return [
    stylesheets(),
    {
      name: 'fluixi-stylesheets-entry',
      transform(code: string, id: string, options?: { ssr?: boolean }) {
        if (!options?.ssr || stripExt(id) !== serverEntry) return null;
        // Appended, so every line keeps its number and the entry's source map stays right.
        return { code: code + `\nexport { setStylesheetUrls as ${SET_STYLESHEET_URLS_EXPORT} } from '@fluixi/core';\n`, map: null };
      },
    },
  ];
}

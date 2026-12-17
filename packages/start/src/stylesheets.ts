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
import { relative, resolve, sep } from 'node:path';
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
    moduleIdsVitePlugin(cfg),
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

/** Where the build writes each module's stylesheets, in `dist/server`. */
export const MODULE_ASSETS_FILE = 'module-assets.json';

/** The modules' stylesheets the build wrote, or null for a build without the file. */
export function readModuleAssets(serverDir: string): Record<string, string[]> | null {
  const file = resolve(serverDir, MODULE_ASSETS_FILE);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, string[]>) : null;
}

/** The key of the map the tagging code writes to; `moduleIdOf` in `@fluixi/core` reads it. */
const MODULE_IDS = "globalThis[Symbol.for('fluixi.moduleIds')]";

type AstNode = { type?: string; start?: number; end?: number; source?: { type?: string; value?: unknown } } & Record<string, unknown>;

/** Every `import('literal')` in a parsed module: where it ends, and the literal. */
function dynamicImports(node: unknown, found: { end: number; source: string }[] = []): { end: number; source: string }[] {
  if (!node || typeof node !== 'object') return found;
  const n = node as AstNode;
  if (n.type === 'ImportExpression' && n.source?.type === 'Literal' && typeof n.source.value === 'string' && typeof n.end === 'number') {
    found.push({ end: n.end, source: n.source.value });
  }
  for (const value of Object.values(n)) {
    if (Array.isArray(value)) for (const item of value) dynamicImports(item, found);
    else if (value && typeof value === 'object') dynamicImports(value, found);
  }
  return found;
}

/** `() => import('…')` in the app's code: the loaders `lazy` is given. */
function importLoaders(node: unknown, found: { start: number; end: number; source: string }[] = []): { start: number; end: number; source: string }[] {
  if (!node || typeof node !== 'object') return found;
  const n = node as AstNode & { body?: AstNode; start?: number };
  const body = n.body;
  if (
    n.type === 'ArrowFunctionExpression' &&
    body?.type === 'ImportExpression' &&
    body.source?.type === 'Literal' &&
    typeof body.source.value === 'string' &&
    typeof n.start === 'number' &&
    typeof n.end === 'number'
  ) {
    found.push({ start: n.start, end: n.end, source: body.source.value });
  }
  for (const value of Object.values(n)) {
    if (Array.isArray(value)) for (const item of value) importLoaders(item, found);
    else if (value && typeof value === 'object') importLoaders(value, found);
  }
  return found;
}

/**
 * In the server build and the dev server, each module an app's own code loads with
 * `import('…')` is tagged, once loaded, with its id relative to the root: the key of Vite's
 * client manifest. A lazy component that renders records it, and the host links that module's
 * stylesheets. The rewrite appends to the expression on its line, so line numbers do not move.
 */
export function moduleIdsVitePlugin(cfg: { root: string }): unknown {
  const root = resolve(cfg.root);
  return {
    name: 'fluixi-module-ids',
    async transform(this: any, code: string, id: string, options?: { ssr?: boolean }) {
      const file = id.split('?')[0]!;
      if (!/\.[cm]?[jt]sx?$/.test(file) || file.includes('/node_modules/') || !code.includes('import(')) return null;
      let ast: unknown;
      try {
        ast = this.parse(code);
      } catch {
        return null;
      }
      const idOf = async (source: string, ssr: boolean) => {
        const target = await this.resolve(source, id, { ssr });
        return target && !target.external ? relative(root, target.id.split('?')[0]!).split(sep).join('/') : undefined;
      };
      if (!options?.ssr) {
        // The browser: each loader carries the id of the module it loads, so the client can load
        // the lazy components a server page rendered before it hydrates them.
        let out = code;
        for (const { start, end, source } of importLoaders(ast).sort((a, b) => b.start - a.start)) {
          const relativeId = await idOf(source, false);
          if (!relativeId) continue;
          out = out.slice(0, start) + `Object.assign(${out.slice(start, end)}, { [Symbol.for('fluixi.moduleId')]: ${JSON.stringify(relativeId)} })` + out.slice(end);
        }
        return out === code ? null : { code: out, map: null };
      }
      const found = dynamicImports(ast);
      if (found.length === 0) return null;
      let out = code;
      for (const { end, source } of found.sort((a, b) => b.end - a.end)) {
        const target = await this.resolve(source, id, { ssr: true });
        if (!target || target.external) continue;
        const relativeId = relative(root, target.id.split('?')[0]!).split(sep).join('/');
        out = out.slice(0, end) + `.then((m) => ((${MODULE_IDS} ??= new WeakMap()).set(m, ${JSON.stringify(relativeId)}), m))` + out.slice(end);
      }
      return out === code ? null : { code: out, map: null };
    },
  };
}

/**
 * The built files of the stylesheets an app loads on demand, by the name it imports them with.
 *
 * A stylesheet imported with `import('…/glass.css')` becomes its own file in a browser build,
 * fetched when that import runs. A server that wants it in the page from the first paint (the
 * reader's skin) needs that file's URL, which only the build knows. This plugin writes it to
 * `stylesheets.json` next to the assets, keyed by the import as written:
 *
 * ```json
 * { "@fluixi-ui/skin-glass/styles.css": ["/assets/glass-Bc1x.css"] }
 * ```
 *
 * Any server can read it: `@fluixi/start` does, and so can one written in another language. A
 * stylesheet imported statically is part of its importer's CSS and is not listed. An aliased
 * import is listed as the alias resolves, since Vite applies aliases before any plugin sees it.
 * A server build is left alone.
 *
 * @module
 */
import type { Plugin } from 'vite';

/** Options of {@link stylesheets}. */
export interface StylesheetsOptions {
  /** File name of the list written next to the assets. Default `stylesheets.json`. */
  manifest?: string;
}

/** Each stylesheet loaded on demand, as imported, with the URLs of the files it was built into. */
export type StylesheetsManifest = Record<string, string[]>;

/** The default file name of the list. */
export const STYLESHEETS_MANIFEST = 'stylesheets.json';

const STYLESHEET = /\.(css|less|sass|scss|styl|stylus|pcss|postcss|sss)$/;

type Chunk = {
  type: string;
  isDynamicEntry?: boolean;
  facadeModuleId?: string | null;
  viteMetadata?: { importedCss?: Set<string> };
};

export function stylesheets(options: StylesheetsOptions = {}): Plugin {
  let base = '/';
  let browser = true;
  let serving = false;
  let split = true;
  // Resolved module id → the specifiers it was imported as.
  const imported = new Map<string, Set<string>>();

  return {
    name: 'fluixi:stylesheets',
    // Before Vite's own resolver, which would otherwise answer first and hide the import.
    enforce: 'pre',
    configResolved(config) {
      serving = config.command === 'serve';
      browser = !config.build.ssr;
      split = config.build.cssCodeSplit !== false;
      // A server prints these URLs into pages at any path: they must be absolute.
      base = config.base.startsWith('/') ? config.base : '/';
    },
    async resolveId(source, importer, resolveOptions) {
      if (serving || !browser || !importer || !STYLESHEET.test(source)) return null;
      const resolved = await this.resolve(source, importer, { ...resolveOptions, skipSelf: true });
      if (resolved && !resolved.external) {
        const as = imported.get(resolved.id) ?? new Set<string>();
        as.add(source);
        imported.set(resolved.id, as);
      }
      return resolved;
    },
    generateBundle(_, bundle) {
      if (serving || !browser) return;
      const list: StylesheetsManifest = {};
      for (const file of Object.values(bundle) as Chunk[]) {
        if (file.type !== 'chunk' || !file.isDynamicEntry || !file.facadeModuleId) continue;
        const as = imported.get(file.facadeModuleId);
        const css = [...(file.viteMetadata?.importedCss ?? [])].map((name) => base + name);
        if (!as || css.length === 0) continue;
        for (const specifier of as) list[specifier] = css;
      }
      if (!split && imported.size > 0) {
        this.warn('cssCodeSplit is off: every stylesheet is in one file, so none loads on demand and stylesheets.json lists none.');
      }
      const sorted = Object.fromEntries(Object.entries(list).sort(([a], [b]) => a.localeCompare(b)));
      this.emitFile({ type: 'asset', fileName: options.manifest ?? STYLESHEETS_MANIFEST, source: `${JSON.stringify(sorted, null, 2)}\n` });
    },
  };
}

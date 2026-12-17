import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, sep } from 'node:path';
import { createFilter, type FilterPattern, type Plugin } from 'vite';
import { createVitePlugin, hotRewrite, type CompilerOptions } from '@fluixi/compiler/integrations';
import { withGraphChannel } from './graph-channel.js';

export type FluixiViteOptions = CompilerOptions & {
  /**
   * Swap an edited component in place in dev, keeping the rest of the page's state, instead of
   * reloading the page. Default true. `// @refresh reload` in a file opts that file out.
   *
   * `{ keepState: true }` also keeps the edited component's signals and stores, matched by the
   * order its body creates them, and its children's, matched by position. Off by default;
   * `// @refresh reset` in a file opts that file out.
   */
  hot?: boolean | { keepState?: boolean };
  /**
   * Files the plugin compiles, as globs or regular expressions matched against the module id;
   * relative globs resolve from the Vite root. By default every file the compiler takes. Two JSX
   * transforms cannot share a file: with React or Vue in the same project, exclude their files
   * here and include them in their plugin.
   */
  include?: FilterPattern;
  exclude?: FilterPattern;
};

/**
 * Modules the plugin's output imports in dev that the app's source never names: the compiled
 * runtime, the hot runtime and the devtools agent's reactive graph. Vite's dependency scan reads
 * the source before any plugin runs, so it finds them only when the first page asks, then
 * prebundles them and reloads. Named up front, they are ready on the first load.
 */
function devRuntime(options: FluixiViteOptions): string[] {
  const settings = options as { signalModule?: string; controlFlowModule?: string; reactiveModule?: string };
  const ids = [
    settings.signalModule ?? '@fluixi/dom',
    settings.controlFlowModule ?? '@fluixi/dom',
    settings.reactiveModule ?? '@fluixi/reactive/signal',
    '@fluixi/reactive',
  ];
  if (options.hot !== false) ids.push('@fluixi/dom/hot');
  return [...new Set(ids)];
}

/**
 * Whether the package of `id` comes from `node_modules`. One linked from source is served as
 * source and must stay out of a prebundle, which would carry a second copy of the runtime.
 */
function installed(id: string, root = process.cwd()): boolean {
  const name = id.split('/').slice(0, id.startsWith('@') ? 2 : 1).join('/');
  try {
    const file = createRequire(join(root, 'package.json')).resolve(`${name}/package.json`);
    return realpathSync(file).includes(`${sep}node_modules${sep}`);
  } catch {
    return false;
  }
}

/**
 * Fluixi Vite plugin.
 *
 * @example
 * ```ts
 * import { defineConfig } from 'vite';
 * import { fluixi } from '@fluixi/vite-plugin';
 *
 * export default defineConfig({
 *   plugins: [fluixi()],
 * });
 * ```
 */
export function fluixi(options: FluixiViteOptions = {}): Plugin {
  // The compiler reads this object per transform, so turning source marks on once the
  // command is known reaches every file: they are worth their size in dev and nothing in a
  // build, which is why the answer waits for configResolved.
  const settings = options as FluixiViteOptions & {
    sourceLocations?: boolean;
    sourceLocationsExternal?: boolean;
    sourceRoot?: string;
  };
  let serving = false;
  const filtered = options.include !== undefined || options.exclude !== undefined;
  let owns = filtered ? createFilter(options.include, options.exclude) : () => true;
  const enabled = () => serving && settings.devtools !== false;

  const base = createVitePlugin<Plugin>(settings);
  const inherited = base.configResolved as ((config: unknown) => void | Promise<void>) | undefined;
  const compile = base.transform as (this: unknown, code: string, id: string, opts?: { ssr?: boolean }) => Promise<unknown>;
  const configure = base.config as ((this: unknown, ...args: unknown[]) => Record<string, any>) | undefined;
  const source = `/** @jsxImportSource ${(options as { importSource?: string }).importSource || '@fluixi/jsx'} */ `;

  // With the files split between plugins, the JSX this plugin leaves to Vite's transform takes
  // Fluixi's runtime through a pragma in each file it owns, and the project-wide import source
  // stays the default for the other plugin's files. Kept on the first line, so line numbers in
  // source maps hold.
  const markSource = (id: string, result: unknown, code: string): unknown => {
    if (!filtered || !/\.[jt]sx$/.test(id) || id.includes('?')) return result;
    const out = !result ? { code, map: null } : typeof result === 'string' ? { code: result, map: null } : (result as { code: string; map?: unknown });
    return /^\s*\/\*\*?\s*@jsxImportSource\s/.test(out.code) ? result : { ...out, code: source + out.code };
  };

  const start = () => {
    settings.sourceLocations = true;
    // Marking a dependency is for someone working on the framework, so it is asked for.
    settings.sourceLocationsExternal =
      typeof settings.devtools === 'object' && settings.devtools.external === true;
  };

  return withGraphChannel(
    {
      ...base,
      config(this: unknown, ...args: unknown[]) {
        const config = configure?.apply(this, args);
        const user = args[0] as { root?: string } | undefined;
        const env = args[1] as { command?: string } | undefined;
        const runtime = env?.command === 'serve' ? devRuntime(options).filter((id) => installed(id, user?.root)) : [];
        if (config && runtime.length) {
          const include = (config.optimizeDeps?.include as string[] | undefined) ?? [];
          config.optimizeDeps = { ...config.optimizeDeps, include: [...include, ...runtime] };
        }
        if (!filtered || !config) return config;
        if (config.oxc?.jsx) config.oxc = { ...config.oxc, jsx: { runtime: config.oxc.jsx.runtime } };
        if (config.esbuild) delete config.esbuild.jsxImportSource;
        return config;
      },
      // Awaited: the compiler's own hook loads the transform it needs for component styles, and
      // Vite starts transforming as soon as every configResolved has settled.
      async configResolved(config: { root?: string; command?: string }) {
        await inherited?.(config);
        // `serve` covers vitest as well as the dev server, and a test run has no page to
        // watch: the marks would only change what the compiler emits under test. The
        // channel turns them on from configureServer, which only a real server calls.
        serving = config?.command === 'serve';
        settings.sourceRoot = config.root;
        if (filtered) owns = createFilter(options.include, options.exclude, { resolve: config.root });
      },
      // After the compiler, on the app's own files, in dev: the server render goes through it too,
      // so both sides have the same structure to hydrate.
      async transform(this: unknown, code: string, id: string, opts?: { ssr?: boolean }) {
        if (!owns(id)) return null;
        const result = (await compile.call(this, code, id, opts)) as { code: string; map?: unknown } | string | null | undefined;
        // The app's own files only: a package linked from outside the root (a workspace copy of
        // the framework or a component library) is left as it is.
        const own = settings.sourceRoot !== undefined && id.startsWith(settings.sourceRoot.replace(/\/$/, '') + '/');
        if (!serving || options.hot === false || !own || !/\.[cm]?[jt]sx?$/.test(id) || id.includes('/node_modules/') || id.startsWith('\0') || id.includes('?')) {
          return markSource(id, result, code);
        }
        // A module with nothing to compile (no JSX, no html``) comes back null: a custom element
        // in plain TypeScript still needs its swap.
        const compiled = !result ? { code, map: null } : typeof result === 'string' ? { code: result, map: null } : result;
        const file = id.slice(settings.sourceRoot!.replace(/\/$/, '').length + 1);
        const hot = hotRewrite(compiled.code, file, { keepState: typeof options.hot === 'object' && !!options.hot.keepState });
        return markSource(id, hot ? { ...compiled, code: hot } : result ?? null, code);
      },
    } as Plugin,
    enabled,
    start,
  );
}

export default fluixi;

export { share, type ShareOptions, type ShareManifest } from './share.js';
export { stylesheets, STYLESHEETS_MANIFEST, type StylesheetsOptions, type StylesheetsManifest } from './stylesheets.js';

// Backwards-compatible alias (matches the name fluixi has historically used).
export { createVitePlugin };
export type { CompilerOptions };

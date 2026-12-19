import { existsSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { installed } from './dedupe-plugin.js';

/** The frameworks a start app can host components of. */
export const FRAMEWORKS = ['react', 'vue'] as const;
export type FrameworkName = (typeof FRAMEWORKS)[number];

/** A Vite plugin, or several, as the app built it. */
export type FrameworkPluginInstance = { name: string } | readonly { name: string }[];

export interface FrameworkSetup {
  /**
   * The framework's files, as globs from the app root. Fluixi's compiler leaves them alone.
   * React's default to `src/react/**`. Vue's are `.vue` files wherever they are.
   */
  files?: string | string[];
  /**
   * Options for the framework's standard Vite plugin, which start loads (`@vitejs/plugin-react`,
   * `@vitejs/plugin-vue`) and limits to `files`. Or the plugin itself, for another one (SWC, the
   * React Compiler's setup): start then adds it as given, and its own `include` is the app's.
   */
  plugin?: Record<string, unknown> | FrameworkPluginInstance;
  /**
   * Packages whose components are the framework's, by name (`'@headlessui/react'`), subpaths
   * included. Used as a tag in a Fluixi file, their components render through the adapter, as
   * the framework's own files do. The server bundles them: a component library often imports its
   * own CSS, which Node cannot load.
   */
  packages?: string | string[];
  /**
   * A module, from the app root, that sets up every tree of the framework a guest creates, on the
   * server and in the browser. React: its default export is a component placed around each root,
   * for the app's providers (`({ children }) => <ThemeProvider theme={theme}>{children}</ThemeProvider>`);
   * start compiles it with React's files. Vue: its default export runs on each app before it
   * renders (`(app) => app.use(vuetify)`). Found without this option at `src/react.setup.tsx`
   * and `src/vue.setup.ts` (or `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`); `false` turns that off.
   */
  setup?: string | false;
  /**
   * React only: in development, add `/** @jsxImportSource react *\/` to React's `.tsx` / `.jsx`
   * files without a JSX line, so TypeScript reads them as React. On by default.
   */
  jsxHeader?: boolean;
}

/**
 * `true` takes the conventions: React's files in `src/react/`, Vue's `.vue` files anywhere, each
 * framework's setup module at `src/<name>.setup.*`. A glob or a list of them names React's files
 * somewhere else.
 */
export interface FrameworksConfig {
  react?: true | string | string[] | FrameworkSetup;
  vue?: true | string | string[] | FrameworkSetup;
}

/** The packages every framework lists, which the server bundles. */
export function frameworkPackages(config: FrameworksConfig): string[] {
  const out = new Set<string>();
  for (const entry of Object.values(config)) {
    if (entry && typeof entry === 'object' && !Array.isArray(entry) && entry.packages !== undefined) {
      for (const name of ([] as string[]).concat(entry.packages)) out.add(name);
    }
  }
  return [...out];
}

/** Where React's files are when the app does not say. */
export const REACT_FILES = 'src/react/**';

const SETUP_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs'];

/** The setup module start finds without configuration: `src/<name>.setup.*`. */
function conventionalSetup(root: string, name: FrameworkName): string | undefined {
  return SETUP_EXTENSIONS.map((ext) => `src/${name}.setup${ext}`).find((file) => existsSync(join(root, file)));
}

interface FrameworkFacts {
  adapter: string;
  plugin: string;
  /** Packages that must exist once: their hooks or reactivity break across two copies. */
  dedupe: string[];
  /** Whether its files share extensions with Fluixi's, so the Fluixi compiler must skip them. */
  sharesExtensions: boolean;
}

const FACTS: Record<FrameworkName, FrameworkFacts> = {
  react: { adapter: '@fluixi/react', plugin: '@vitejs/plugin-react', dedupe: ['react', 'react-dom'], sharesExtensions: true },
  vue: { adapter: '@fluixi/vue', plugin: '@vitejs/plugin-vue', dedupe: ['vue'], sharesExtensions: false },
};

interface Normalized {
  files: string[] | undefined;
  packages: string[];
  setup: string | undefined;
  jsxHeader: boolean;
  options: Record<string, unknown>;
  instance: FrameworkPluginInstance | undefined;
}

function isPluginInstance(value: unknown): value is FrameworkPluginInstance {
  if (Array.isArray(value)) return true;
  return typeof value === 'object' && value !== null && typeof (value as { name?: unknown }).name === 'string';
}

function normalize(root: string, name: FrameworkName, entry: NonNullable<FrameworksConfig[FrameworkName]>): Normalized {
  const config: FrameworkSetup = entry === true ? {} : typeof entry === 'string' || Array.isArray(entry) ? { files: entry } : entry;
  const packages = config.packages === undefined ? [] : ([] as string[]).concat(config.packages);
  const shares = FACTS[name].sharesExtensions;
  let listed = config.files === undefined ? undefined : ([] as string[]).concat(config.files);
  if (shares && listed !== undefined && !listed.length) {
    throw new Error(
      `[fluixi] frameworks.${name}.files is empty: name React's files, or leave it out for ${REACT_FILES}. ` +
        `They are .jsx and .tsx like Fluixi's, and the two compilers must not both take them.`,
    );
  }
  // An app that only lists packages and has no src/react/ has no React files to compile.
  if (shares && listed === undefined && !(packages.length && !existsSync(join(root, 'src', name)))) listed = [REACT_FILES];
  const setup = config.setup === false ? undefined : (config.setup ?? conventionalSetup(root, name));
  // React's setup file is JSX for React: it goes with React's files, wherever it lives.
  const files = setup && shares ? [...(listed ?? []), setup.replace(/^\.\//, '')] : listed;
  const plugin = config.plugin;
  const jsxHeader = config.jsxHeader !== false;
  return isPluginInstance(plugin)
    ? { files, packages, setup, jsxHeader, options: {}, instance: plugin }
    : { files, packages, setup, jsxHeader, options: plugin ?? {}, instance: undefined };
}

/** The plugin's entry as the app resolves it; undefined when the app does not have it. */
function resolveFrom(root: string, id: string): string | undefined {
  // Looked for on disk first: a pnpm script exports NODE_PATH, which require also searches.
  if (!installed(root, id)) return undefined;
  try {
    return createRequire(join(root, 'package.json')).resolve(id);
  } catch {
    return undefined;
  }
}

/** What the app's `frameworks` adds to the build: their plugins, Fluixi's exclusions, dedupe. */
export interface FrameworkBuild {
  plugins: unknown[];
  /** Globs the Fluixi compiler must not take. */
  exclude: string[];
  dedupe: string[];
  /**
   * The framework of an import in a Fluixi file, for the compiler: an import of the framework's
   * files or packages. Absent when nothing needs telling (`.vue` files the compiler knows).
   */
  guests?: (source: string, importer: string, resolved?: string) => FrameworkName | undefined;
  /** The setup module of each framework that has one, absolute. */
  setups: Partial<Record<FrameworkName, string>>;
  /** React's files the dev server gives the JSX line to; empty when `jsxHeader` is false. */
  reactHeader: string[];
}

/** How an import that names a file without its extension can be written. */
const SUFFIXES = ['', '.tsx', '.jsx', '.ts', '.js', '/index.tsx', '/index.jsx', '/index.ts', '/index.js'];

/**
 * What a relative or root import names on disk, for a compile outside Vite that has no resolved
 * file: anything else (a package, an alias) is only known to Vite's resolution.
 */
function fileOf(root: string, source: string, importer: string): string | undefined {
  if (!source.startsWith('.') && !source.startsWith('/')) return undefined;
  const base = source.startsWith('.') ? resolve(dirname(importer.split('?')[0]!), source) : join(root, source);
  return SUFFIXES.map((suffix) => base + suffix).find((file) => existsSync(file)) ?? base;
}

async function guestsOf(
  root: string,
  entries: { name: FrameworkName; files: string[] | undefined; packages: string[] }[],
): Promise<FrameworkBuild['guests']> {
  const { createFilter } = await import('vite');
  const rules = entries
    .filter((entry) => (FACTS[entry.name].sharesExtensions && entry.files?.length) || entry.packages.length)
    .map((entry) => ({
      name: entry.name,
      packages: entry.packages,
      // Vue's files are `.vue`: the compiler knows them, and its globs are the Vue plugin's business.
      files: FACTS[entry.name].sharesExtensions && entry.files?.length ? createFilter(entry.files, undefined, { resolve: root }) : undefined,
    }));
  if (!rules.length) return undefined;
  // The globs resolve from the root as given. Vite hands back real paths, and a root reached
  // through a link (macOS's /var) has another one: such a file is put back under the root.
  const real = realpathSync(root);
  const underRoot = (file: string) => (real !== root && file.startsWith(`${real}/`) ? root + file.slice(real.length) : file);
  return (source, importer, resolved) => {
    for (const rule of rules) if (rule.packages.some((name) => source === name || source.startsWith(`${name}/`))) return rule.name;
    const file = resolved ? underRoot(resolved) : fileOf(root, source, importer);
    if (!file) return undefined;
    for (const rule of rules) {
      if (rule.files?.(file)) return rule.name;
      // An alias or a deep path into a listed package.
      if (rule.packages.some((name) => file.includes(`/node_modules/${name}/`))) return rule.name;
    }
    return undefined;
  };
}

export async function frameworkBuild(root: string, frameworks: FrameworksConfig): Promise<FrameworkBuild> {
  const build: FrameworkBuild = { plugins: [], exclude: [], dedupe: [], setups: {}, reactHeader: [] };
  const named: { name: FrameworkName; files: string[] | undefined; packages: string[] }[] = [];
  for (const name of FRAMEWORKS) {
    const entry = frameworks[name];
    if (entry === undefined) continue;
    const facts = FACTS[name];
    const { files, packages, setup, jsxHeader, options, instance } = normalize(root, name, entry);
    named.push({ name, files, packages });
    if (setup) {
      const file = resolve(root, setup);
      if (!existsSync(file)) throw new Error(`[fluixi] frameworks.${name}.setup names ${setup}, which does not exist.`);
      build.setups[name] = file;
    }
    if (facts.sharesExtensions && files) build.exclude.push(...files);
    if (facts.sharesExtensions && files && jsxHeader) build.reactHeader.push(...files);
    build.dedupe.push(...facts.dedupe);
    if (!installed(root, facts.adapter)) {
      const pair = name === 'vue' ? 'fromVue / toVue' : 'fromReact / toReact';
      console.warn(`[fluixi] frameworks.${name} is set but ${facts.adapter} is not installed: ${pair} come from it.`);
    }
    if (instance) {
      build.plugins.push(instance);
      continue;
    }
    // Only packages, already built: no file of the app is the plugin's, and React's plugin with
    // no `include` would take every .tsx file from Fluixi.
    if (facts.sharesExtensions && !files?.length) continue;
    const file = resolveFrom(root, facts.plugin);
    if (!file) {
      throw new Error(
        `[fluixi] frameworks.${name} needs ${facts.plugin}: install it, or pass the Vite plugin you use as frameworks.${name}.plugin.`,
      );
    }
    const loaded = (await import(pathToFileURL(file).href)) as { default: (options: Record<string, unknown>) => unknown };
    build.plugins.push(loaded.default({ ...(files ? { include: files } : {}), ...options }));
  }
  const guests = await guestsOf(root, named);
  if (guests) build.guests = guests;
  return build;
}

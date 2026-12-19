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
  /** The framework's files, as globs from the app root. Fluixi's compiler leaves them alone. */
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
   * the framework's own files do.
   */
  packages?: string | string[];
}

/**
 * React needs its files, or only packages: its files are `.jsx` / `.tsx` like Fluixi's. Vue's are
 * `.vue`, so `true` is enough.
 */
export interface FrameworksConfig {
  react?: string | string[] | (FrameworkSetup & ({ files: string | string[] } | { packages: string | string[] }));
  vue?: true | string | string[] | FrameworkSetup;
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
  options: Record<string, unknown>;
  instance: FrameworkPluginInstance | undefined;
}

function isPluginInstance(value: unknown): value is FrameworkPluginInstance {
  if (Array.isArray(value)) return true;
  return typeof value === 'object' && value !== null && typeof (value as { name?: unknown }).name === 'string';
}

function normalize(name: FrameworkName, entry: NonNullable<FrameworksConfig[FrameworkName]>): Normalized {
  const setup: FrameworkSetup = entry === true ? {} : typeof entry === 'string' || Array.isArray(entry) ? { files: entry } : entry;
  const files = setup.files === undefined ? undefined : ([] as string[]).concat(setup.files);
  const packages = setup.packages === undefined ? [] : ([] as string[]).concat(setup.packages);
  if (FACTS[name].sharesExtensions && !files?.length && !packages.length) {
    throw new Error(
      `[fluixi] frameworks.${name} needs its files (frameworks: { ${name}: 'src/${name}/**' }): ` +
        `they are .jsx and .tsx like Fluixi's, and the two compilers must not both take them.`,
    );
  }
  const plugin = setup.plugin;
  return isPluginInstance(plugin)
    ? { files, packages, options: {}, instance: plugin }
    : { files, packages, options: plugin ?? {}, instance: undefined };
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
  guests?: (source: string, importer: string) => FrameworkName | undefined;
}

/** How an import that names a file without its extension can be written. */
const SUFFIXES = ['', '.tsx', '.jsx', '.ts', '.js', '/index.tsx', '/index.jsx', '/index.ts', '/index.js'];

/**
 * What an import names on disk: relative to the importer, from the root, or a package resolved
 * from the importer, where a workspace package can point into the framework's files.
 */
function fileOf(root: string, source: string, importer: string): string | undefined {
  const from = importer.split('?')[0]!;
  if (source.startsWith('.') || source.startsWith('/')) {
    const base = source.startsWith('.') ? resolve(dirname(from), source) : join(root, source);
    return SUFFIXES.map((suffix) => base + suffix).find((file) => existsSync(file)) ?? base;
  }
  try {
    const file = realpathSync(createRequire(from).resolve(source));
    // The globs resolve from the root as given; a root reached through a link (macOS's /var)
    // has another real path, which a resolved file carries.
    const real = realpathSync(root);
    return real !== root && file.startsWith(`${real}/`) ? root + file.slice(real.length) : file;
  } catch {
    return undefined;
  }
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
  // Asked for every import of every Fluixi file on each transform: packages resolve once per folder.
  const known = new Map<string, FrameworkName | undefined>();
  return (source, importer) => {
    for (const rule of rules) if (rule.packages.some((name) => source === name || source.startsWith(`${name}/`))) return rule.name;
    const bare = !source.startsWith('.') && !source.startsWith('/');
    const key = bare ? `${dirname(importer.split('?')[0]!)}\0${source}` : undefined;
    if (key && known.has(key)) return known.get(key);
    const file = fileOf(root, source, importer);
    const name = file ? rules.find((rule) => rule.files?.(file))?.name : undefined;
    if (key) known.set(key, name);
    return name;
  };
}

export async function frameworkBuild(root: string, frameworks: FrameworksConfig): Promise<FrameworkBuild> {
  const build: FrameworkBuild = { plugins: [], exclude: [], dedupe: [] };
  const named: { name: FrameworkName; files: string[] | undefined; packages: string[] }[] = [];
  for (const name of FRAMEWORKS) {
    const entry = frameworks[name];
    if (entry === undefined) continue;
    const facts = FACTS[name];
    const { files, packages, options, instance } = normalize(name, entry);
    named.push({ name, files, packages });
    if (facts.sharesExtensions && files) build.exclude.push(...files);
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

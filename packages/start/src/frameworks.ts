import { createRequire } from 'node:module';
import { join } from 'node:path';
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
}

/** React needs its files: they are `.jsx` / `.tsx` like Fluixi's. Vue's are `.vue`, so `true` is enough. */
export interface FrameworksConfig {
  react?: string | string[] | (FrameworkSetup & { files: string | string[] });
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
  if (FACTS[name].sharesExtensions && !files?.length) {
    throw new Error(
      `[fluixi] frameworks.${name} needs its files (frameworks: { ${name}: 'src/${name}/**' }): ` +
        `they are .jsx and .tsx like Fluixi's, and the two compilers must not both take them.`,
    );
  }
  const plugin = setup.plugin;
  return isPluginInstance(plugin)
    ? { files, options: {}, instance: plugin }
    : { files, options: plugin ?? {}, instance: undefined };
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
}

export async function frameworkBuild(root: string, frameworks: FrameworksConfig): Promise<FrameworkBuild> {
  const build: FrameworkBuild = { plugins: [], exclude: [], dedupe: [] };
  for (const name of FRAMEWORKS) {
    const entry = frameworks[name];
    if (entry === undefined) continue;
    const facts = FACTS[name];
    const { files, options, instance } = normalize(name, entry);
    if (facts.sharesExtensions) build.exclude.push(...files!);
    build.dedupe.push(...facts.dedupe);
    if (!installed(root, facts.adapter)) {
      const pair = name === 'vue' ? 'fromVue / toVue' : 'fromReact / toReact';
      console.warn(`[fluixi] frameworks.${name} is set but ${facts.adapter} is not installed: ${pair} come from it.`);
    }
    if (instance) {
      build.plugins.push(instance);
      continue;
    }
    const file = resolveFrom(root, facts.plugin);
    if (!file) {
      throw new Error(
        `[fluixi] frameworks.${name} needs ${facts.plugin}: install it, or pass the Vite plugin you use as frameworks.${name}.plugin.`,
      );
    }
    const loaded = (await import(pathToFileURL(file).href)) as { default: (options: Record<string, unknown>) => unknown };
    build.plugins.push(loaded.default({ ...(files ? { include: files } : {}), ...options }));
  }
  return build;
}

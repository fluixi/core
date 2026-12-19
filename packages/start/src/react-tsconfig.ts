import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseJsonc } from './tsconfig-paths.js';

/**
 * React's files type-checked as React. TypeScript takes one `jsxImportSource` per project, so an
 * app that refers to this file from its `tsconfig.json` gets a second project for them, written
 * here from `frameworks.react`, and type-checks with `tsc -b`. The app's own project excludes
 * them.
 */
export const REACT_TSCONFIG = 'tsconfig.react.json';

const HEADER = '// Written by fluixi from frameworks.react in fluixi.config.ts. Edit that, not this file.\n';

/**
 * A start glob as a tsconfig pattern: a folder stands for everything in it, which `include` and
 * `exclude` read the same way.
 */
export function tsPattern(glob: string): string {
  return glob.replace(/^\.\//, '').replace(/\/\*\*(\/\*)?$/, '');
}

/**
 * The React project: React's files and the app's declaration files. A plain module elsewhere
 * that a React file imports has to be among React's files too (`frameworks.react.files`): the
 * project refuses an import of a file it does not list, and listing every `.ts` file would pull
 * in the Fluixi files they import.
 */
export function reactTsconfigSource(files: string[]): string {
  const config = {
    extends: './tsconfig.json',
    compilerOptions: {
      jsxImportSource: 'react',
      composite: true,
      noEmit: false,
      emitDeclarationOnly: true,
      outDir: 'node_modules/.cache/fluixi/types/react',
      tsBuildInfoFile: 'node_modules/.cache/fluixi/types/react.tsbuildinfo',
    },
    include: [...new Set(files.map(tsPattern)), 'src/**/*.d.ts'],
    exclude: [],
  };
  return HEADER + JSON.stringify(config, null, 2) + '\n';
}

/** Whether the app's project leaves `pattern` out: named, or inside a folder it names. */
function excluded(pattern: string, exclude: string[]): boolean {
  return exclude.some((entry) => {
    const own = tsPattern(entry).replace(/\/$/, '');
    return pattern === own || pattern.startsWith(`${own}/`);
  });
}

/**
 * Keeps `tsconfig.react.json` in step with React's files when the app's `tsconfig.json` refers
 * to it, and returns the React files that project still type-checks with Fluixi's JSX. Writes
 * only on a change, so `tsc -b` and watchers see no new file otherwise.
 */
export function syncReactTsconfig(root: string, files: string[]): string[] {
  const appFile = join(root, 'tsconfig.json');
  if (!files.length || !existsSync(appFile)) return [];
  let app: Record<string, unknown>;
  try {
    app = parseJsonc(readFileSync(appFile, 'utf8'));
  } catch {
    return [];
  }
  const references = Array.isArray(app.references) ? (app.references as { path?: unknown }[]) : [];
  if (!references.some((ref) => typeof ref.path === 'string' && tsPattern(ref.path) === REACT_TSCONFIG)) return [];
  const file = join(root, REACT_TSCONFIG);
  const source = reactTsconfigSource(files);
  if (!existsSync(file) || readFileSync(file, 'utf8') !== source) writeFileSync(file, source);
  const exclude = Array.isArray(app.exclude) ? (app.exclude as unknown[]).filter((e): e is string => typeof e === 'string') : [];
  return [...new Set(files.map(tsPattern))].filter((pattern) => !excluded(pattern, exclude));
}

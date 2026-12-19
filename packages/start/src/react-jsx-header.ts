import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { tsconfigCompilerOptions } from './tsconfig-paths.js';

/**
 * The line that makes TypeScript read a file's JSX as React's. Vite compiles React's files as
 * React without it, but TypeScript takes one JSX setting per project, Fluixi's in a Fluixi app,
 * so a React file without it fails to type. In development start adds it to React's files that
 * lack one, so files from `shadcn add`, a generator or a paste need nothing written by hand.
 * `fluixi check --fix` and the editor plugin's quick fix cover files written while the dev
 * server was not running.
 */
export const REACT_JSX_LINE = '/** @jsxImportSource react */';

/** Whether a leading comment of the file sets its JSX: `@jsxImportSource`, `@jsx` and the like. */
export function hasJsxPragma(text: string): boolean {
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  let comments = '';
  for (;;) {
    while (i < text.length && /\s/.test(text[i]!)) i++;
    if (text.startsWith('//', i)) {
      const end = text.indexOf('\n', i);
      comments += text.slice(i, end === -1 ? text.length : end) + '\n';
      i = end === -1 ? text.length : end;
    } else if (text.startsWith('/*', i)) {
      const end = text.indexOf('*/', i + 2);
      comments += text.slice(i, end === -1 ? text.length : end + 2) + '\n';
      i = end === -1 ? text.length : end + 2;
    } else break;
  }
  return /@jsx(?:ImportSource|Frag|Runtime)?\s/.test(comments);
}

/** The file with the line added, or `undefined` when it sets its JSX already. */
export function withReactJsxLine(text: string): string | undefined {
  if (hasJsxPragma(text)) return undefined;
  const bom = text.charCodeAt(0) === 0xfeff ? '﻿' : '';
  return `${bom}${REACT_JSX_LINE}\n${text.slice(bom.length)}`;
}

const SKIPPED = new Set(['node_modules', 'dist', '.git', '.fluixi', '.output', '.vercel', '.netlify']);

function* walk(dir: string): Generator<string> {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!SKIPPED.has(entry.name) && !entry.name.startsWith('.')) yield* walk(join(dir, entry.name));
    } else if (/\.[jt]sx$/.test(entry.name)) yield join(dir, entry.name);
  }
}

/**
 * Adds the line in development: to every React `.tsx` / `.jsx` file without a JSX line when the
 * server starts, then to each one added or changed. Nothing when the app's tsconfig reads JSX as
 * React's already, and nothing at build: the build does not need it, and CI must not change files.
 */
export function reactJsxHeaderVitePlugin(root: string, globs: string[]) {
  return {
    name: 'fluixi:react-jsx-header',
    apply: 'serve' as const,
    async configureServer(server: {
      watcher: { on(event: 'add' | 'change', listener: (file: string) => void): unknown };
      config: { logger: { info(message: string): void } };
    }) {
      if (!globs.length || tsconfigCompilerOptions(root).jsxImportSource === 'react') return;
      const { createFilter } = await import('vite');
      const isReact = createFilter(globs, undefined, { resolve: root });
      const fix = (file: string) => {
        if (!/\.[jt]sx$/.test(file) || !isReact(file)) return;
        let text: string;
        try {
          text = readFileSync(file, 'utf8');
        } catch {
          return;
        }
        const next = withReactJsxLine(text);
        if (next === undefined) return;
        writeFileSync(file, next);
        server.config.logger.info(`  fluixi: added ${REACT_JSX_LINE} to ${relative(root, file)}`);
      };
      for (const file of walk(root)) fix(file);
      server.watcher.on('add', fix);
      server.watcher.on('change', fix);
    },
  };
}

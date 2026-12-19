import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { hasJsxPragma, REACT_JSX_LINE, reactJsxHeaderVitePlugin, withReactJsxLine } from './react-jsx-header.js';
import { frameworkBuild } from './frameworks.js';

function app(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'fx-jsx-header-'));
  for (const [file, text] of Object.entries({ 'tsconfig.json': '{ "compilerOptions": { "jsxImportSource": "@fluixi/jsx" } }', ...files })) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return root;
}

/** Starts the plugin against a stand-in dev server; returns the watcher's listeners and the log. */
async function serve(root: string, globs: string[]) {
  const listeners: Record<string, (file: string) => void> = {};
  const logged: string[] = [];
  await reactJsxHeaderVitePlugin(root, globs).configureServer({
    watcher: { on: (event, listener) => (listeners[event] = listener) },
    config: { logger: { info: (message) => logged.push(message) } },
  });
  return { listeners, logged };
}

describe('the React JSX line', () => {
  it('is read from the leading comments only, in any of its forms', () => {
    expect(hasJsxPragma(`${REACT_JSX_LINE}\nexport {};`)).toBe(true);
    expect(hasJsxPragma('// licence\n/** @jsxImportSource @emotion/react */\nexport {};')).toBe(true);
    expect(hasJsxPragma('/** @jsx jsx */ export {};')).toBe(true);
    expect(hasJsxPragma('export {};\n/** @jsxImportSource react */')).toBe(false);
    expect(hasJsxPragma("'use client';\n/** @jsxImportSource react */")).toBe(false);
    expect(hasJsxPragma('/** about @jsxImportSourced things */')).toBe(false);
  });

  it('goes first, after a byte order mark, and only once', () => {
    expect(withReactJsxLine('// licence\nexport {};')).toBe(`${REACT_JSX_LINE}\n// licence\nexport {};`);
    expect(withReactJsxLine('﻿export {};')).toBe(`﻿${REACT_JSX_LINE}\nexport {};`);
    expect(withReactJsxLine(`${REACT_JSX_LINE}\nexport {};`)).toBeUndefined();
  });

  it("is added in development to React's files without a JSX line, at start and as they come", async () => {
    const root = app({
      'src/react/ui/button.tsx': 'export const Button = () => null;\n',
      'src/react/emotion.tsx': '/** @jsxImportSource @emotion/react */\nexport const E = () => null;\n',
      'src/react/util.ts': 'export const one = 1;\n',
      'src/routes/index.tsx': 'export default () => null;\n',
      'node_modules/pkg/src/react/x.tsx': 'export {};\n',
    });
    const { listeners, logged } = await serve(root, ['src/react/**']);
    const read = (file: string) => readFileSync(join(root, file), 'utf8');
    expect(read('src/react/ui/button.tsx')).toBe(`${REACT_JSX_LINE}\nexport const Button = () => null;\n`);
    expect(read('src/react/emotion.tsx').startsWith('/** @jsxImportSource @emotion/react */')).toBe(true);
    expect(read('src/react/util.ts')).toBe('export const one = 1;\n');
    expect(read('src/routes/index.tsx')).toBe('export default () => null;\n');
    expect(read('node_modules/pkg/src/react/x.tsx')).toBe('export {};\n');
    expect(logged).toEqual([`  fluixi: added ${REACT_JSX_LINE} to src/react/ui/button.tsx`]);

    writeFileSync(join(root, 'src/react/ui/dialog.tsx'), 'export const Dialog = () => null;\n');
    listeners.add!(join(root, 'src/react/ui/dialog.tsx'));
    expect(read('src/react/ui/dialog.tsx').startsWith(REACT_JSX_LINE)).toBe(true);
    // Overwritten by a tool, as `shadcn add --overwrite` does.
    writeFileSync(join(root, 'src/react/ui/button.tsx'), 'export const Button = () => 1;\n');
    listeners.change!(join(root, 'src/react/ui/button.tsx'));
    listeners.change!(join(root, 'src/react/ui/button.tsx'));
    expect(read('src/react/ui/button.tsx')).toBe(`${REACT_JSX_LINE}\nexport const Button = () => 1;\n`);
  });

  it("does nothing when the app's tsconfig reads JSX as React's already", async () => {
    const root = app({ 'tsconfig.json': '{ "compilerOptions": { "jsxImportSource": "react" } }', 'src/react/a.tsx': 'export {};\n' });
    await serve(root, ['src/react/**']);
    expect(readFileSync(join(root, 'src/react/a.tsx'), 'utf8')).toBe('export {};\n');
  });

  it("covers React's files and setup module, unless jsxHeader is false", async () => {
    const root = app({ 'src/react/a.tsx': '', 'src/react.setup.tsx': '' });
    expect((await frameworkBuild(root, { react: { plugin: [] } })).reactHeader).toEqual(['src/react/**', 'src/react.setup.tsx']);
    expect((await frameworkBuild(root, { react: { plugin: [], jsxHeader: false } })).reactHeader).toEqual([]);
    expect((await frameworkBuild(root, { vue: { plugin: [] } })).reactHeader).toEqual([]);
  });
});

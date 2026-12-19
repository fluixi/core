import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, statSync, writeFileSync, existsSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseJsonc } from './tsconfig-paths.js';
import { REACT_TSCONFIG, reactTsconfigSource, syncReactTsconfig, tsPattern } from './react-tsconfig.js';

function app(tsconfig?: string): string {
  const root = mkdtempSync(join(tmpdir(), 'fx-react-tsconfig-'));
  if (tsconfig !== undefined) writeFileSync(join(root, 'tsconfig.json'), tsconfig);
  return root;
}

const referring = (exclude: string[]) =>
  `{
  // the app's own project
  "compilerOptions": { "jsxImportSource": "@fluixi/jsx", "noEmit": true },
  "include": ["src"],
  "exclude": ${JSON.stringify(exclude)},
  "references": [{ "path": "./tsconfig.react.json" }],
}`;

describe('tsconfig.react.json', () => {
  it('turns start globs into tsconfig patterns', () => {
    expect(tsPattern('src/react/**')).toBe('src/react');
    expect(tsPattern('./src/react/**/*')).toBe('src/react');
    expect(tsPattern('src/react.setup.tsx')).toBe('src/react.setup.tsx');
    expect(tsPattern('src/**/*.react.tsx')).toBe('src/**/*.react.tsx');
  });

  it('extends the app project with React JSX and lists React files and declaration files', () => {
    const config = parseJsonc(reactTsconfigSource(['src/react/**', 'src/react.setup.tsx', 'src/react/**']));
    expect(config).toMatchObject({
      extends: './tsconfig.json',
      compilerOptions: { jsxImportSource: 'react', composite: true, noEmit: false, emitDeclarationOnly: true },
      include: ['src/react', 'src/react.setup.tsx', 'src/**/*.d.ts'],
      exclude: [],
    });
  });

  it('is written only for an app whose tsconfig.json refers to it', () => {
    const plain = app('{ "include": ["src"] }');
    expect(syncReactTsconfig(plain, ['src/react/**'])).toEqual([]);
    expect(existsSync(join(plain, REACT_TSCONFIG))).toBe(false);
    expect(syncReactTsconfig(app(), ['src/react/**'])).toEqual([]);
    const referred = app(referring(['src/react', 'src/react.setup.tsx']));
    expect(syncReactTsconfig(referred, ['src/react/**', 'src/react.setup.tsx'])).toEqual([]);
    expect(readFileSync(join(referred, REACT_TSCONFIG), 'utf8')).toBe(reactTsconfigSource(['src/react/**', 'src/react.setup.tsx']));
  });

  it('leaves an unchanged file alone and rewrites one that went out of step', () => {
    const root = app(referring(['src/react']));
    syncReactTsconfig(root, ['src/react/**']);
    const file = join(root, REACT_TSCONFIG);
    utimesSync(file, new Date(0), new Date(0));
    syncReactTsconfig(root, ['src/react/**']);
    expect(statSync(file).mtimeMs).toBe(0);
    syncReactTsconfig(root, ['src/widgets/**']);
    expect(readFileSync(file, 'utf8')).toContain('"src/widgets"');
  });

  it('names the React files the app project still type-checks', () => {
    const root = app(referring(['src/react', 'dist']));
    expect(syncReactTsconfig(root, ['src/react/**', 'src/react/deep/**', 'src/react.setup.tsx', 'src/widgets/**'])).toEqual([
      'src/react.setup.tsx',
      'src/widgets',
    ]);
  });
});

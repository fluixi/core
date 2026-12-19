import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setupShadcn, SHADCN_DEPENDENCIES } from './shadcn.js';

const SHEET = `@import 'tailwindcss';\n\n@theme {\n}\n`;

function app(files: Record<string, string> = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'fx-shadcn-'));
  const all = {
    'package.json': JSON.stringify({ devDependencies: { tailwindcss: '^4', '@tailwindcss/vite': '^4' } }),
    'tsconfig.json': '{ "compilerOptions": { "paths": { "~/*": ["./src/*"] } } }',
    'src/styles.css': SHEET,
    ...files,
  };
  for (const [file, text] of Object.entries(all)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return root;
}

const read = (root: string, file: string) => readFileSync(join(root, file), 'utf8');

describe('fluixi add shadcn', () => {
  it('writes components.json on ~/react and the theme', () => {
    const root = app();
    const setup = setupShadcn(root, { react: true });
    expect(setup).toEqual({ written: ['components.json', 'src/styles.css'], dependencies: ['tw-animate-css'] });
    expect(SHADCN_DEPENDENCIES).toEqual(['tw-animate-css']);
    const config = JSON.parse(read(root, 'components.json'));
    expect(config.aliases).toEqual({ components: '~/react', ui: '~/react/ui', utils: '~/react/lib/utils', lib: '~/react/lib', hooks: '~/react/hooks' });
    expect(config).toMatchObject({ rsc: false, tsx: true, tailwind: { css: 'src/styles.css', config: '' } });
    const sheet = read(root, 'src/styles.css');
    expect(sheet.startsWith(`@import 'tailwindcss';\n@import 'tw-animate-css';\n`)).toBe(true);
    expect(sheet).toContain("[data-theme='dark'] {");
    expect(sheet).toContain('@theme inline {');
  });

  it('keeps a theme the app has, and takes another stylesheet', () => {
    const root = app({ 'src/app.css': `@import "tailwindcss";\n:root { --color-background: white; }\n` });
    expect(setupShadcn(root, { react: true, css: 'src/app.css' }).written).toEqual(['components.json']);
    expect(JSON.parse(read(root, 'components.json')).tailwind.css).toBe('src/app.css');
  });

  it('refuses an app it cannot set up, writing nothing', () => {
    const cases: [string, Record<string, string>, { react: boolean; css?: string }, RegExp][] = [
      ['react off', {}, { react: false }, /turn React on first/],
      ['no tailwind', { 'package.json': '{}' }, { react: true }, /needs Tailwind CSS v4/],
      ['tailwind 3', { 'package.json': JSON.stringify({ devDependencies: { tailwindcss: '^3.4.0' } }) }, { react: true }, /needs Tailwind CSS v4/],
      ['set up already', { 'components.json': '{}' }, { react: true }, /exists already/],
      ['no stylesheet', {}, { react: true, css: 'src/missing.css' }, /src\/missing.css does not exist/],
      ['no ~/ path', { 'tsconfig.json': '{ "compilerOptions": {} }' }, { react: true }, /has no "~\/\*" path/],
    ];
    for (const [name, files, options, message] of cases) {
      const root = app(files);
      expect(() => setupShadcn(root, options), name).toThrow(message);
      expect(read(root, 'src/styles.css'), name).toBe(SHEET);
      if (name !== 'set up already') expect(existsSync(join(root, 'components.json')), name).toBe(false);
    }
  });
});

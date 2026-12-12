/**
 * `stylesheets()` against real Vite builds: a stylesheet loaded on demand is listed under the
 * name it is imported as, with the file it was built into; one imported statically is not.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build, type InlineConfig } from 'vite';
import { stylesheets } from './stylesheets.js';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'fluixi-stylesheets-'));
  // A package with a skin and a local one, both loaded on demand, and the page's own stylesheet,
  // imported statically.
  mkdirSync(join(root, 'node_modules', 'my-skins'), { recursive: true });
  writeFileSync(join(root, 'node_modules', 'my-skins', 'package.json'), '{ "name": "my-skins", "version": "1.0.0" }\n');
  writeFileSync(join(root, 'node_modules', 'my-skins', 'glass.css'), '.glass { color: blue; }\n');
  mkdirSync(join(root, 'skins'));
  writeFileSync(join(root, 'skins', 'paper.css'), '.paper { color: tan; }\n');
  writeFileSync(join(root, 'page.css'), 'body { margin: 0; }\n');
  writeFileSync(
    join(root, 'main.js'),
    [
      "import './page.css';",
      // Used, or the build drops the imports as dead code.
      "window.skins = { glass: () => import('my-skins/glass.css'), paper: () => import('./skins/paper.css') };",
    ].join('\n'),
  );
  writeFileSync(
    join(root, 'index.html'),
    '<!doctype html><html><head><title>t</title></head><body><script type="module" src="/main.js"></script></body></html>',
  );
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const config = (over: InlineConfig = {}): InlineConfig => ({
  root,
  logLevel: 'silent',
  plugins: [stylesheets()],
  build: { outDir: join(root, 'dist'), emptyOutDir: true, minify: false },
  ...over,
});

const list = () => JSON.parse(readFileSync(join(root, 'dist', 'stylesheets.json'), 'utf8')) as Record<string, string[]>;

describe('stylesheets() in a browser build', () => {
  it('lists each stylesheet loaded on demand under its import, with its own built file', async () => {
    await build(config());
    const written = list();
    expect(Object.keys(written)).toEqual(['./skins/paper.css', 'my-skins/glass.css']);
    for (const files of Object.values(written)) {
      expect(files).toHaveLength(1);
      expect(files[0]).toMatch(/^\/assets\/.+\.css$/);
      expect(existsSync(join(root, 'dist', files[0]!))).toBe(true);
    }
    expect(readFileSync(join(root, 'dist', written['my-skins/glass.css']![0]!), 'utf8')).toContain('.glass');
    // The page's own stylesheet is in the entry's CSS, not on demand.
    expect(JSON.stringify(written)).not.toContain('page');
  });

  it('prefixes the deployment base', async () => {
    await build(config({ base: '/static/app/' }));
    expect(list()['my-skins/glass.css']![0]).toMatch(/^\/static\/app\/assets\/.+\.css$/);
  });

  it('writes nothing for a server build', async () => {
    await build(config({ build: { ssr: join(root, 'main.js'), outDir: join(root, 'dist'), emptyOutDir: true } }));
    expect(existsSync(join(root, 'dist', 'stylesheets.json'))).toBe(false);
  });

  it('warns and lists none when CSS is not split', async () => {
    const warnings: string[] = [];
    await build(
      config({
        logLevel: 'warn',
        customLogger: { info() {}, warn: (m: string) => warnings.push(m), warnOnce: (m: string) => warnings.push(m), error() {}, clearScreen() {}, hasErrorLogged: () => false, hasWarned: false } as never,
        build: { outDir: join(root, 'dist'), emptyOutDir: true, cssCodeSplit: false },
      }),
    );
    expect(list()).toEqual({});
    expect(warnings.some((m) => m.includes('cssCodeSplit is off'))).toBe(true);
  });
});

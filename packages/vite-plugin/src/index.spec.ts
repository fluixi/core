import { describe, it, expect } from 'vitest';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fluixi } from './index.js';

// Validate the plugin end-to-end: its transform() runs the Fluixi compile.
// transform() only needs babel (no vite server).
async function runTransform(opts: any, code: string): Promise<string> {
  const plugin: any = fluixi(opts);
  const out = await plugin.transform(code, 'App.tsx');
  return (out && out.code) || '';
}

describe('@fluixi/vite-plugin', () => {
  it('exposes a pre-enforced vite plugin with a transform', () => {
    const p: any = fluixi();
    expect(p.name).toBeTruthy();
    expect(p.enforce).toBe('pre');
    expect(typeof p.transform).toBe('function');
    // sets the automatic jsxImportSource for esbuild pre-pass
    expect(p.config().esbuild.jsx).toBe('automatic');
    // Vite 8 bundles with Rolldown and transforms with Oxc: the same setting goes there.
    const oxc = (p.config as (this: unknown) => any).call({ meta: { rolldownVersion: '1.2.12' } });
    expect(oxc.oxc.jsx).toEqual({ runtime: 'automatic', importSource: '@fluixi/jsx' });
    expect(oxc.esbuild).toBeUndefined();
  });

  it('turns on dev CSS maps, unless the app set them', () => {
    const p: any = fluixi();
    expect(p.config({}).css).toEqual({ devSourcemap: true });
    expect(p.config({ css: { devSourcemap: false } }).css).toBeUndefined();
  });

  it('compiles JSX to @fluixi/dom runtime calls', async () => {
    const code = await runTransform(
      { importSource: '@fluixi/dom', signalModule: '@fluixi/dom', controlFlowModule: '@fluixi/dom' },
      'export const A = (x) => <div id="a">{x()}</div>;',
    );
    expect(code).toMatch(/createNativeElement|templateNode/);
    expect(code).toContain('insert');
    // There is no jsx-factory backend: the output is runtime calls, never jsx().
    expect(code).not.toMatch(/\bjsx\(/);
  });

  it('leaves excluded files to another JSX plugin', async () => {
    const root = mkdtempSync(join(tmpdir(), 'fx-filter-'));
    const p: any = fluixi({ exclude: ['src/react/**', /\.react\.tsx$/] });
    await p.configResolved({ root, command: 'build' });
    const jsx = 'export const A = () => <div className="a" />;';
    expect(await p.transform(jsx, join(root, 'src/react/Card.tsx'))).toBeNull();
    expect(await p.transform(jsx, join(root, 'src/chart.react.tsx'))).toBeNull();
    expect((await p.transform(jsx, join(root, 'src/App.tsx')))?.code).toMatch(/templateNode|createNativeElement/);
  });

  it('compiles only included files when include is set', async () => {
    const root = mkdtempSync(join(tmpdir(), 'fx-filter-'));
    const p: any = fluixi({ include: ['src/fluixi/**'] });
    await p.configResolved({ root, command: 'build' });
    const jsx = 'export const A = () => <div />;';
    expect(await p.transform(jsx, join(root, 'src/App.tsx'))).toBeNull();
    expect((await p.transform(jsx, join(root, 'src/fluixi/App.tsx')))?.code).toMatch(/templateNode|createNativeElement/);
  });

  it('keeps the project JSX import source when the files are split, and marks its own files', async () => {
    const root = mkdtempSync(join(tmpdir(), 'fx-filter-'));
    const p: any = fluixi({ exclude: ['src/react/**'] });
    const config = p.config.call({ meta: { rolldownVersion: '1' } }, {}, { mode: 'development' });
    expect(config.oxc.jsx).toEqual({ runtime: 'automatic' });
    expect(fluixi().config.call({ meta: { rolldownVersion: '1' } }, {}, { mode: 'development' }).oxc.jsx.importSource).toBe('@fluixi/jsx');
    await p.configResolved({ root, command: 'build' });
    const owned = await p.transform('export const n = 1;', join(root, 'src/app.tsx'));
    expect(owned.code.startsWith('/** @jsxImportSource @fluixi/jsx */ ')).toBe(true);
    expect(await p.transform('export const n = 1;', join(root, 'src/util.ts'))).toBeNull();
    const marked = '/** @jsxImportSource other */\nexport const n = 1;';
    expect(await p.transform(marked, join(root, 'src/app.tsx'))).toBeNull();
  });

  it('asks Vite to prebundle the runtime it imports in dev, when installed', () => {
    const installed = mkdtempSync(join(tmpdir(), 'fx-hot-'));
    mkdirSync(join(installed, 'node_modules/@fluixi/dom'), { recursive: true });
    writeFileSync(join(installed, 'package.json'), '{}');
    writeFileSync(join(installed, 'node_modules/@fluixi/dom/package.json'), JSON.stringify({ name: '@fluixi/dom', exports: { './package.json': './package.json' } }));
    const run = (options: object, root: string, command: string) =>
      (fluixi(options) as any).config.call({ meta: { rolldownVersion: '1' } }, { root }, { mode: 'development', command }).optimizeDeps?.include;
    expect(run({}, installed, 'serve')).toEqual(['@fluixi/dom', '@fluixi/dom/hot']);
    expect(run({}, installed, 'build')).toBeUndefined();
    expect(run({ hot: false }, installed, 'serve')).toEqual(['@fluixi/dom']);
    const linked = mkdtempSync(join(tmpdir(), 'fx-hot-'));
    writeFileSync(join(linked, 'package.json'), '{}');
    mkdirSync(join(linked, 'node_modules/@fluixi'), { recursive: true });
    mkdirSync(join(linked, 'packages/dom'), { recursive: true });
    writeFileSync(join(linked, 'packages/dom/package.json'), JSON.stringify({ name: '@fluixi/dom', exports: { './package.json': './package.json' } }));
    symlinkSync(join(linked, 'packages/dom'), join(linked, 'node_modules/@fluixi/dom'));
    expect(run({}, linked, 'serve')).toBeUndefined();
  });

  it('compiles html`` templates through the same pipeline', async () => {
    const code = await runTransform(
      { importSource: '@fluixi/dom', signalModule: '@fluixi/dom', controlFlowModule: '@fluixi/dom' },
      'import { html } from "@fluixi/core";\nexport const A = (x) => html`<div id="a">${x()}</div>`;',
    );
    expect(code).toMatch(/createNativeElement|templateNode/);
    expect(code).not.toMatch(/\bhtml`/);
  });
});

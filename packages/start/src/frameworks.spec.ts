import { describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { frameworkBuild } from './frameworks.js';

/** An app root with `packages` installed as stubs; a plugin stub returns its options. */
function app(packages: string[]): string {
  const root = mkdtempSync(join(tmpdir(), 'fx-frameworks-'));
  writeFileSync(join(root, 'package.json'), '{"name":"app"}');
  for (const name of packages) {
    const dir = join(root, 'node_modules', name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, main: 'index.js' }));
    writeFileSync(join(dir, 'index.js'), `module.exports = (options) => ({ name: '${name}', options });`);
  }
  return root;
}

const all = ['@fluixi/react', '@fluixi/vue', '@vitejs/plugin-react', '@vitejs/plugin-vue'];

describe('frameworks', () => {
  it('adds nothing when no framework is named', async () => {
    expect(await frameworkBuild(app([]), {})).toEqual({ plugins: [], exclude: [], dedupe: [] });
  });

  it('loads the standard plugins, limits React to its files and keeps them from Fluixi', async () => {
    const build = await frameworkBuild(app(all), {
      react: { files: ['src/react/**'], plugin: { babel: { plugins: ['x'] } } },
      vue: true,
    });
    expect(build.plugins).toEqual([
      { name: '@vitejs/plugin-react', options: { include: ['src/react/**'], babel: { plugins: ['x'] } } },
      { name: '@vitejs/plugin-vue', options: {} },
    ]);
    expect(build.exclude).toEqual(['src/react/**']);
    expect(build.dedupe).toEqual(['react', 'react-dom', 'vue']);
  });

  it('takes a plugin the app built, as given, without the standard one installed', async () => {
    const swc = { name: 'vite:react-swc' };
    const build = await frameworkBuild(app(['@fluixi/react']), { react: { files: 'src/react/**', plugin: swc } });
    expect(build.plugins).toEqual([swc]);
    expect(build.exclude).toEqual(['src/react/**']);
    const pair = [{ name: 'vite:vue' }, { name: 'vite:vue-jsx' }];
    expect((await frameworkBuild(app(['@fluixi/vue']), { vue: { plugin: pair } })).plugins).toEqual([pair]);
  });

  it('refuses React without its files', async () => {
    await expect(frameworkBuild(app(all), { react: { files: [] } })).rejects.toThrow(/frameworks\.react needs its files/);
    await expect(frameworkBuild(app(all), { react: true as never })).rejects.toThrow(/needs its files/);
  });

  it('names the plugin to install when it is missing', async () => {
    await expect(frameworkBuild(app(['@fluixi/vue']), { vue: true })).rejects.toThrow(
      /frameworks\.vue needs @vitejs\/plugin-vue: install it/,
    );
  });

  it('warns when the adapter is not installed', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await frameworkBuild(app(['@vitejs/plugin-react']), { react: 'src/react/**' });
    expect(String(warn.mock.calls[0]?.[0])).toContain('@fluixi/react is not installed: fromReact / toReact');
    warn.mockRestore();
  });
});

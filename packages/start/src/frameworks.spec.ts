import { describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { frameworkBuild } from './frameworks.js';
import { resolveConfig } from './config.js';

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
    expect(await frameworkBuild(app([]), {})).toEqual({ plugins: [], exclude: [], dedupe: [], setups: {}, reactHeader: [] });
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

  it('takes src/react/ for React when the app names no files, and refuses an empty list', async () => {
    const build = await frameworkBuild(app(all), { react: true });
    expect(build.exclude).toEqual(['src/react/**']);
    expect((build.plugins[0] as { options: { include: string[] } }).options.include).toEqual(['src/react/**']);
    await expect(frameworkBuild(app(all), { react: { files: [] } })).rejects.toThrow(/frameworks\.react\.files is empty/);
  });

  it('compiles no React files for an app with only packages and no src/react/', async () => {
    const without = await frameworkBuild(app(all), { react: { packages: ['@acme/ui'] } });
    expect(without.exclude).toEqual([]);
    expect(without.plugins).toEqual([]);
    const root = app(all);
    mkdirSync(join(root, 'src/react'), { recursive: true });
    expect((await frameworkBuild(root, { react: { packages: ['@acme/ui'] } })).exclude).toEqual(['src/react/**']);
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

describe('frameworks: listed packages', () => {
  it('bundles them on the server, with what the app lists itself, once each', () => {
    const cfg = resolveConfig({
      ssrNoExternal: ['vuetify', /^@acme\//],
      frameworks: { react: { packages: ['@mui/material', '@mui/x-data-grid'] }, vue: { packages: 'vuetify' } },
    });
    expect(cfg.ssrNoExternal).toEqual(['vuetify', /^@acme\//, '@mui/material', '@mui/x-data-grid']);
    expect(resolveConfig({ frameworks: { react: true, vue: true } }).ssrNoExternal).toEqual([]);
  });
});

describe('frameworks: setup modules', () => {
  it('compiles React\'s setup file with React\'s files and reports both setups', async () => {
    const root = app(all);
    mkdirSync(join(root, 'src'), { recursive: true });
    writeFileSync(join(root, 'src/react-setup.tsx'), 'export default () => null;');
    writeFileSync(join(root, 'src/vue-app.ts'), 'export default () => {};');
    const build = await frameworkBuild(root, {
      react: { files: 'src/react/**', setup: './src/react-setup.tsx' },
      vue: { setup: 'src/vue-app.ts' },
    });
    expect(build.exclude).toEqual(['src/react/**', 'src/react-setup.tsx']);
    expect((build.plugins[0] as { options: { include: string[] } }).options.include).toEqual(['src/react/**', 'src/react-setup.tsx']);
    expect(build.setups).toEqual({ react: join(root, 'src/react-setup.tsx'), vue: join(root, 'src/vue-app.ts') });
  });

  it('finds src/<name>.setup.* without the option, unless it is false', async () => {
    const root = app(all);
    mkdirSync(join(root, 'src'), { recursive: true });
    writeFileSync(join(root, 'src/react.setup.tsx'), 'export default () => null;');
    writeFileSync(join(root, 'src/vue.setup.ts'), 'export default () => {};');
    const found = await frameworkBuild(root, { react: true, vue: true });
    expect(found.setups).toEqual({ react: join(root, 'src/react.setup.tsx'), vue: join(root, 'src/vue.setup.ts') });
    expect(found.exclude).toEqual(['src/react/**', 'src/react.setup.tsx']);
    const off = await frameworkBuild(root, { react: { setup: false }, vue: { setup: false } });
    expect(off.setups).toEqual({});
    expect(off.exclude).toEqual(['src/react/**']);
  });

  it('refuses a setup module that does not exist', async () => {
    await expect(frameworkBuild(app(all), { vue: { setup: 'src/missing.ts' } })).rejects.toThrow(/frameworks\.vue\.setup names src\/missing\.ts/);
  });

  it('registers each setup with its adapter, and only in the app entries', async () => {
    const { frameworkSetupSource, frameworkSetupVitePlugin } = await import('./app-plugin.js');
    expect(frameworkSetupSource({ vue: '/app/src/vue-app.ts' })).toBe(
      "import { setupVueApps } from '@fluixi/vue';\nimport vueSetup from \"/app/src/vue-app.ts\";\nsetupVueApps(vueSetup);\n",
    );
    expect(frameworkSetupSource({ react: '/app/src/r.tsx' })).toContain('setupReactRoots(reactSetup);');
    const plugin = frameworkSetupVitePlugin({ root: '/app', clientEntry: 'src/entry-client.tsx', serverEntry: 'src/entry-server.ts' }, { vue: '/app/src/vue-app.ts' });
    expect(plugin.transform('x', '/app/src/entry-client.tsx', {}).code).toBe("import 'virtual:fluixi-framework-setup';x");
    expect(plugin.transform('x', '/app/src/entry-server.ts', { ssr: true }).code).toBe("import 'virtual:fluixi-framework-setup';x");
    expect(plugin.transform('x', '/app/src/entry-server.ts', {})).toBeNull();
    expect(plugin.transform('x', '/app/src/routes/index.tsx', {})).toBeNull();
  });
});

describe('frameworks: which imports are guests', () => {
  /** An app with `src/react/Card.tsx`, `src/react/form/index.tsx` and `src/fluixi/Card.tsx`. */
  function withFiles(): string {
    const root = app(all);
    for (const file of ['src/react/Card.tsx', 'src/react/form/index.tsx', 'src/fluixi/Card.tsx']) {
      mkdirSync(join(root, file, '..'), { recursive: true });
      writeFileSync(join(root, file), 'export {};');
    }
    return root;
  }

  it('names an import of the React files, found without its extension', async () => {
    const root = withFiles();
    const { guests } = await frameworkBuild(root, { react: 'src/react/**' });
    const importer = join(root, 'src/routes/index.tsx');
    expect(guests!('../react/Card', importer)).toBe('react');
    expect(guests!('../react/Card.tsx', importer)).toBe('react');
    expect(guests!('../react/form', importer)).toBe('react');
    expect(guests!('/src/react/Card', importer)).toBe('react');
    expect(guests!('../fluixi/Card', importer)).toBeUndefined();
    expect(guests!('react', importer)).toBeUndefined();
  });

  it('names a package that resolves into the React files, as a workspace package does', async () => {
    const root = withFiles();
    const pkg = join(root, 'packages', 'widgets');
    mkdirSync(join(pkg, 'src', 'react'), { recursive: true });
    writeFileSync(join(pkg, 'src', 'react', 'Form.tsx'), 'export {};');
    writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: 'widgets', exports: { './react': './src/react/Form.tsx' } }));
    symlinkSync(pkg, join(root, 'node_modules', 'widgets'), 'dir');
    const { guests } = await frameworkBuild(root, { react: 'packages/widgets/src/react/**' });
    const importer = join(root, 'src/routes/index.tsx');
    // Vite hands back the real path through the link.
    expect(guests!('widgets/react', importer, realpathSync(join(pkg, 'src/react/Form.tsx')))).toBe('react');
    expect(guests!('missing-package', importer)).toBeUndefined();
  });

  it('names an alias by the file Vite resolved it to', async () => {
    const root = withFiles();
    const { guests } = await frameworkBuild(root, { react: 'src/react/**' });
    const importer = join(root, 'src/routes/index.tsx');
    expect(guests!('@/react/Card', importer, join(root, 'src/react/Card.tsx'))).toBe('react');
    expect(guests!('~/components/Badge', importer, join(root, 'src/components/Badge.tsx'))).toBeUndefined();
    // Without Vite's answer an alias is not known.
    expect(guests!('@/react/Card', importer)).toBeUndefined();
  });

  it('names a deep import of a listed package by where it resolved', async () => {
    const root = withFiles();
    const { guests } = await frameworkBuild(root, { react: { packages: ['@acme/ui'] } });
    const importer = join(root, 'src/routes/index.tsx');
    expect(guests!('#ui', importer, join(root, 'node_modules/@acme/ui/dist/index.mjs'))).toBe('react');
    expect(guests!('#ui', importer, join(root, 'node_modules/@acme/ui-extra/dist/index.mjs'))).toBeUndefined();
  });

  it('reads the importer without its query', async () => {
    const root = withFiles();
    const { guests } = await frameworkBuild(root, { react: 'src/react/**' });
    expect(guests!('../react/Card', `${join(root, 'src/routes/index.tsx')}?import`)).toBe('react');
  });

  it('names a listed package and its subpaths, not one that only shares the prefix', async () => {
    const { guests } = await frameworkBuild(app(all), {
      react: { files: 'src/react/**', packages: ['@acme/ui'] },
      vue: { packages: 'vue-widgets' },
    });
    expect(guests!('@acme/ui', '/x.tsx')).toBe('react');
    expect(guests!('@acme/ui/dialog', '/x.tsx')).toBe('react');
    expect(guests!('@acme/ui-extra', '/x.tsx')).toBeUndefined();
    expect(guests!('vue-widgets', '/x.tsx')).toBe('vue');
  });

  it('takes React packages alone, without loading its plugin', async () => {
    const build = await frameworkBuild(app(all), { react: { packages: '@acme/ui' } });
    expect(build.plugins).toEqual([]);
    expect(build.exclude).toEqual([]);
    expect(build.guests!('@acme/ui', '/x.tsx')).toBe('react');
  });

  it('has nothing to tell for Vue files alone', async () => {
    expect((await frameworkBuild(app(all), { vue: true })).guests).toBeUndefined();
  });
});

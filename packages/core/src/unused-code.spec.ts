// @vitest-environment node
/** An app bundles the parts of core it uses. Code that runs on import kept the rest of it in. */
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

async function modulesOf(contents: string, dev = false): Promise<string[]> {
  const result = await build({
    stdin: { contents, resolveDir: fileURLToPath(new URL('.', import.meta.url)), loader: 'ts' },
    bundle: true,
    minify: true,
    format: 'esm',
    platform: 'browser',
    conditions: ['development'],
    define: {
      'process.env.NODE_ENV': dev ? '"development"' : '"production"',
      __DEV__: String(dev),
      __FLUIXI_SERVER__: 'false',
    },
    write: false,
    metafile: true,
    outfile: 'out.js',
    logLevel: 'silent',
  });
  const inputs = Object.values(result.metafile.outputs)[0].inputs;
  return Object.keys(inputs).filter((file) => inputs[file].bytesInOutput > 0);
}

const has = (files: string[], path: string) => files.some((file) => file.endsWith(path));

describe('what an app bundles', () => {
  it('leaves out the router data, Suspense and themes an app does not use', async () => {
    const files = await modulesOf(`import { For, signal } from './index.js'; console.log(For, signal);`);
    expect(has(files, 'flow/for.ts')).toBe(true);
    expect(files.filter((file) => /router\/|render\/suspense|theme\/|storage\//.test(file))).toEqual([]);
  }, 30_000);

  it('keeps what route data registers on load, for an app that uses it', async () => {
    const files = await modulesOf(`import { cache } from './lib/router/index.js'; console.log(cache);`);
    expect(has(files, 'router/data.ts')).toBe(true);
  }, 30_000);

  it.each(['mount', 'startClient'])('registers the version in development through %s', async (name) => {
    const files = await modulesOf(`import { ${name} } from './lib/client/index.js'; ${name}(() => null, null);`, true);
    expect(has(files, 'core/src/version.generated.ts') || files.includes('src/version.generated.ts')).toBe(true);
  }, 30_000);
});

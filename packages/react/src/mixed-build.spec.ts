import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { fluixi } from '@fluixi/vite-plugin';
import { build, type Rollup } from 'vite';

const root = fileURLToPath(new URL('../test/mixed', import.meta.url));

async function bundle(plugins: unknown[]): Promise<string> {
  const result = (await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: plugins as never,
    build: {
      write: false,
      minify: false,
      lib: { entry: 'src/main.tsx', formats: ['es'], fileName: 'main' },
      rollupOptions: { external: (id) => /^(react|@fluixi)(\/|$)/.test(id) || id.startsWith('@fluixi/') },
    },
  })) as Rollup.RollupOutput[] | Rollup.RollupOutput;
  const output = Array.isArray(result) ? result[0] : result;
  return output.output.map((chunk) => ('code' in chunk ? chunk.code : '')).join('\n');
}

describe('a project with Fluixi and React files', () => {
  it('compiles each file with its own JSX transform when the plugins split the files', async () => {
    const code = await bundle([fluixi({ exclude: ['src/react/**'] }), react({ include: ['src/react/**'] })]);
    expect(code).toMatch(/from "react\/jsx(-dev)?-runtime"/);
    expect(code).not.toMatch(/from "@fluixi\/jsx/);
    expect(code).toMatch(/from "@fluixi\/dom"/);
  }, 60_000);
});

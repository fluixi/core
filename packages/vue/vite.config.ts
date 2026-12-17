import { defineConfig } from 'vite';

export default defineConfig(() => ({
  root: __dirname,
  cacheDir: '../../node_modules/.vite/packages/vue',
  plugins: [],
  test: {
    passWithNoTests: true,
    name: '@fluixi/vue',
    watch: false,
    globals: true,
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    exclude: ['src/**/*.browser.spec.ts'],
    reporters: ['default'],
  },
}));

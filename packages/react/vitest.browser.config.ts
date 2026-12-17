import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

const test = (name: string) => ({
  name,
  include: ['src/**/*.browser.spec.ts'],
  globals: true,
  browser: {
    enabled: true,
    provider: playwright(),
    headless: true,
    instances: [{ browser: 'chromium' as const }],
  },
});

// browser first, as a page resolves: react-dom/server otherwise picks its Node build.
const conditions = ['browser', 'development', 'import', 'default'];

// Every spec runs against React 19 and React 18, which report errors differently.
export default defineConfig({
  test: {
    projects: [
      { resolve: { conditions }, test: test('react-19') },
      {
        resolve: {
          conditions,
          alias: [
            { find: /^react-dom(\/.*)?$/, replacement: 'react-dom-18$1' },
            { find: /^react(\/.*)?$/, replacement: 'react-18$1' },
          ],
        },
        test: test('react-18'),
      },
    ],
  },
});

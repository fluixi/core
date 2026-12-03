import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { scanRoutes } from './route-scanner.js';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'fluixi-route-data-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const hasRouteData = (source: string) => {
  writeFileSync(join(dir, 'page.tsx'), source);
  return scanRoutes(dir, { extensions: ['.tsx'] }).find((route) => route.filePath.endsWith('page.tsx'))?.hasRouteData;
};

describe('routeData detection', () => {
  it('finds a declared routeData', () => {
    expect(hasRouteData('export const routeData = async () => ({});\nexport default function Page() {}\n')).toBe(true);
    expect(hasRouteData('export async function routeData() {}\nexport default function Page() {}\n')).toBe(true);
  });

  it('finds a routeData re-exported from another module, or exported under that name', () => {
    expect(hasRouteData("export { default, routeData } from './other.js';\n")).toBe(true);
    expect(hasRouteData("const load = async () => ({});\nexport { load as routeData };\nexport default function Page() {}\n")).toBe(true);
  });

  it('ignores a routeData exported under another name, or as a type only', () => {
    expect(hasRouteData("export { routeData as other } from './other.js';\nexport default function Page() {}\n")).toBe(false);
    expect(hasRouteData("export type { routeData } from './other.js';\nexport default function Page() {}\n")).toBe(false);
    expect(hasRouteData('export default function Page() {}\n')).toBe(false);
  });
});

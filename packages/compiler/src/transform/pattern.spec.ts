import { it, expect } from 'vitest';
import { transformTemplates } from './templates.js';

it('one pattern rule covers every component in a directory', () => {
  const out = transformTemplates(
    'export function App() { return <div><Summary /><RevenueChart load:visible="200px" /></div>; }',
    'a.tsx',
    {
      format: 'jsx',
      runtimeModule: '@fluixi/dom',
      // No per-component entries at all.
      resolve: [{ match: /^([A-Z]\w+)$/, module: '/src/components/$1.tsx' }],
    } as never,
  )!;
  console.log(out.code);
  expect(out.unresolvedDiagnostics).toBeUndefined();
});

it('a pattern rule leaves the router components to the router', () => {
  const out = transformTemplates(
    'export function Nav() { return <nav><Link href="/rooms">Rooms</Link><Card /><Outlet /></nav>; }',
    'nav.tsx',
    {
      format: 'jsx',
      runtimeModule: '@fluixi/dom',
      resolve: [{ match: /^([A-Z]\w+)$/, module: '/src/components/$1.tsx' }],
    } as never,
  )!;
  expect(out.code).toMatch(/import \{[^}]*\bLink\b[^}]*\} from "@fluixi\/core\/router"/);
  expect(out.code).toMatch(/import \{[^}]*\bOutlet\b[^}]*\} from "@fluixi\/core\/router"/);
  expect(out.code).toContain('/src/components/Card.tsx');
  expect(out.code).not.toContain('/src/components/Link.tsx');
  expect(out.code).not.toContain('/src/components/Outlet.tsx');
});

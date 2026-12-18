/**
 * Both paths compile `"use server"`, and a mismatch between them is not a
 * cosmetic difference: the client stub and the server registration are produced
 * by separate builds of the same file and have to agree on the id.
 */
import { describe, it, expect } from 'vitest';
import { transformServerFns } from './server-fns.js';
import { transformServerFunctions } from '../frontend/babel/server-functions.js';

const SRC = {
  arrow: 'export const getUser = async (id) => { "use server"; return db.find(id); };',
  declaration: 'export async function save(x) { "use server"; return db.put(x); }',
  two: [
    'const a = async () => { "use server"; return 1; };',
    'const b = async () => { "use server"; return 2; };',
  ].join('\n'),
  none: 'export const plain = () => 1;',
  nested: 'const outer = async () => { "use server"; const inner = () => { "use server"; return 1; }; return inner; };',
};

const ids = (code: string) => [...code.matchAll(/"([0-9a-f]+:\d+)"/g)].map((m) => m[1]);

describe('transformServerFns', () => {
  it('leaves a file with no directive alone', () => {
    expect(transformServerFns(SRC.none, { ssr: false, filename: 't.ts' })).toBeNull();
  });

  it('client build ships a stub, never the body', () => {
    const out = transformServerFns(SRC.arrow, { ssr: false, filename: 't.ts' })!.code;
    expect(out).toContain('$$createServerReference');
    expect(out).not.toContain('db.find');
  });

  it('server build keeps the body and registers it', () => {
    const out = transformServerFns(SRC.arrow, { ssr: true, filename: 't.ts' })!.code;
    expect(out).toContain('$$registerServerFn');
    expect(out).toContain('db.find');
    expect(out).not.toContain('"use server"');
  });

  it('a function declaration becomes a binding', () => {
    const client = transformServerFns(SRC.declaration, { ssr: false, filename: 't.ts' })!.code;
    expect(client).toMatch(/const save = \$\$createServerReference\("[^"]+"\);/);
    const server = transformServerFns(SRC.declaration, { ssr: true, filename: 't.ts' })!.code;
    expect(server).toMatch(/const save = \$\$registerServerFn\("[^"]+", async function save/);
  });

  it('does not descend into a nested directive', () => {
    const out = transformServerFns(SRC.nested, { ssr: true, filename: 't.ts' })!.code;
    expect(ids(out)).toHaveLength(1);
  });

  it('emits a source map', () => {
    const out = transformServerFns(SRC.arrow, { ssr: true, filename: 't.ts' })!;
    expect(out.map.mappings.length).toBeGreaterThan(0);
  });
});

const FILE = [
  "'use server';",
  "import { db } from './db.server';",
  "import { z } from 'zod';",
  'const id = z.string();',
  'export interface User { name: string }',
  'export type Id = string;',
  'export async function getUser(raw: unknown) { return db.find(id.parse(raw)); }',
  'export const save = async (user: User) => db.put(user);',
].join('\n');

describe("a file that starts with 'use server'", () => {
  it('ships only stubs to the client: no imports, helpers or bodies', () => {
    const out = transformServerFns(FILE, { ssr: false, filename: '/app/src/users.ts', root: '/app' })!.code;
    expect(out).toMatch(/export const getUser = \$\$createServerReference\("[0-9a-f]+:0"\);/);
    expect(out).toMatch(/export const save = \$\$createServerReference\("[0-9a-f]+:1"\);/);
    expect(out).not.toContain('db.server');
    expect(out).not.toContain('zod');
    expect(out).not.toContain('db.find');
    expect(out).toContain('export interface User');
    expect(out).toContain('export type Id = string;');
  });

  it('registers every exported function on the server and keeps the rest', () => {
    const out = transformServerFns(FILE, { ssr: true, filename: '/app/src/users.ts', root: '/app' })!.code;
    expect(out).toMatch(/export const getUser = \$\$registerServerFn\("[0-9a-f]+:0", async function getUser/);
    expect(out).toMatch(/export const save = \$\$registerServerFn\("[0-9a-f]+:1", async \(user: User\) => db\.put\(user\)\);/);
    expect(out).toContain("import { db } from './db.server';");
    expect(out).not.toContain("'use server'");
  });

  it('gives the same ids on both builds and on the babel path', () => {
    const opts = { filename: '/app/src/users.ts', root: '/app' };
    const client = transformServerFns(FILE, { ...opts, ssr: false })!.code;
    const server = transformServerFns(FILE, { ...opts, ssr: true })!.code;
    const viaBabel = transformServerFunctions(FILE, { ...opts, ssr: false })!.code;
    expect(ids(client)).toEqual(ids(server));
    expect(ids(viaBabel)).toEqual(ids(client));
    expect(ids(client)).toHaveLength(2);
  });

  it('refuses an export that is not a function', () => {
    const src = "'use server';\nexport const limit = 10;";
    expect(() => transformServerFns(src, { ssr: false, filename: 'limits.ts' })).toThrow(/exports only functions.*limit/);
  });

  it('refuses a default export and a re-export, which have no name to call', () => {
    expect(() => transformServerFns("'use server';\nexport default async () => 1;", { ssr: false, filename: 'a.ts' })).toThrow(/default/);
    expect(() => transformServerFns("'use server';\nexport { a } from './a';", { ssr: false, filename: 'b.ts' })).toThrow(/re-export|declared/);
  });

  it('ignores a commented directive, at the top of a file or in a function body', () => {
    const commentedFile = "// 'use server';\nimport { db } from './db';\nexport async function f() { return db; }";
    const blockFile = "/* 'use server'; */\nexport async function f() { return 1; }";
    const commentedBody = 'export async function f() {\n  // "use server";\n  return 1;\n}';
    for (const src of [commentedFile, blockFile, commentedBody]) {
      expect(transformServerFns(src, { ssr: false, filename: 'd.ts' })).toBeNull();
      expect(transformServerFunctions(src, { ssr: false, filename: 'd.ts' })).toBeNull();
    }
  });

  it('takes a directive after a leading comment', () => {
    const src = "// users\n'use server';\nexport async function f() { return 1; }";
    expect(transformServerFns(src, { ssr: false, filename: 'e.ts' })!.code).toContain('$$createServerReference');
  });

  it('ignores the words in a string that is not the first statement', () => {
    const src = "export const label = 'use server';\nexport async function f() { return label; }";
    expect(transformServerFns(src, { ssr: false, filename: 'g.ts' })).toBeNull();
  });

  it('reads a directive after comments only', () => {
    const later = "import x from 'x';\n'use server';\nexport async function f() { return x; }";
    expect(transformServerFns(later, { ssr: false, filename: 'c.ts' })).toBeNull();
  });
});

describe('ids match the babel path', () => {
  for (const [name, src] of Object.entries(SRC)) {
    if (name === 'none') continue;
    it(name, () => {
      const opts = { ssr: false, filename: '/app/src/t.ts', root: '/app' };
      const native = transformServerFns(src, opts)!;
      const viaBabel = transformServerFunctions(src, opts)!;
      expect(ids(native.code)).toEqual(ids(viaBabel.code));
    });
  }

  it('the same file gives the same ids on both builds', () => {
    const opts = { filename: '/app/src/t.ts', root: '/app' };
    const client = transformServerFns(SRC.two, { ...opts, ssr: false })!.code;
    const server = transformServerFns(SRC.two, { ...opts, ssr: true })!.code;
    expect(ids(client)).toEqual(ids(server));
    expect(ids(client)).toHaveLength(2);
  });
});

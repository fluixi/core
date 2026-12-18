/**
 * `"use server"`: a function carrying the directive runs only on the server and
 * is callable from the client over RPC.
 *
 *   const getUser = async (id) => { 'use server'; return db.users.find(id); };
 *
 * Server build keeps the body and registers it under a stable id; client build
 * drops the body entirely and leaves a stub that calls it. The id is
 * `hash(relativeFile):indexInFile` and has to come out the same on both builds,
 * so the walk order matters as much as the hash does.
 */
import { parse } from '@babel/parser';
import MagicString from 'magic-string';
import { serverFnId } from './server-fn-id.js';

interface Node {
  type: string;
  start: number;
  end: number;
  [key: string]: any;
}

const RUNTIME = '@fluixi/start/server-fn';

export interface ServerFnOptions {
  ssr: boolean;
  filename: string;
  root?: string;
  runtimeModule?: string;
}

const FUNCTION_TYPES = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
]);

/** The `'use server'` directive on a function's block body, if it carries one. */
function directive(node: Node): Node | null {
  if (!FUNCTION_TYPES.has(node.type)) return null;
  const body = node.body as Node | undefined;
  if (!body || body.type !== 'BlockStatement') return null; // an expression body cannot carry one
  for (const d of (body.directives ?? []) as Node[]) {
    if (d.value?.value === 'use server') return d;
  }
  return null;
}

/**
 * Server functions in source order, not descending into one already found, a
 * nested `"use server"` belongs to the body that is about to be replaced or
 * shipped whole, exactly as the babel visitor's `path.skip()` decided.
 */
function findServerFns(node: any, out: Array<{ fn: Node; directive: Node }>): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) findServerFns(child, out);
    return;
  }
  if (typeof node.type === 'string') {
    const found = directive(node as Node);
    if (found) {
      out.push({ fn: node as Node, directive: found });
      return; // do not descend
    }
  }
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'leadingComments' || key === 'trailingComments') continue;
    findServerFns(node[key], out);
  }
}

const FUNCTION_VALUES = new Set(['ArrowFunctionExpression', 'FunctionExpression']);

/** Whether the program holds a `"use server"` directive: a comment or a string elsewhere is not one. */
export function hasServerDirective(program: any): boolean {
  if (hasFileDirective(program)) return true;
  const found: Array<{ fn: Node; directive: Node }> = [];
  findServerFns(program, found);
  return found.length > 0;
}

/** Whether the file's first statement is a `"use server"` directive. */
export function hasFileDirective(program: any): boolean {
  return (program.directives ?? []).some((d: Node) => d.value?.value === 'use server');
}

/**
 * A file that starts with `"use server"`: each exported function is a server function. The
 * client gets a module of stubs, nothing else from the file (imports, helpers, values), so
 * server-only code it imports never reaches the browser. Type exports stay for the checker.
 */
function transformServerFile(
  code: string,
  program: any,
  options: ServerFnOptions,
): { code: string; map: ReturnType<MagicString['generateMap']> } {
  const fail = (what: string) => {
    throw new Error(`${options.filename}: a "use server" file exports only functions it declares; ${what}.`);
  };
  const functions: Array<{ name: string; value: Node; declaration: boolean }> = [];
  const types: Node[] = [];
  for (const statement of program.body as Node[]) {
    if (statement.type === 'ExportDefaultDeclaration') fail('give the default export a name and export it by that name');
    if (statement.type === 'ExportAllDeclaration') fail('a re-export runs no code of this file, so it cannot be called; declare the function here');
    if (statement.type !== 'ExportNamedDeclaration') continue;
    if (statement.exportKind === 'type') {
      types.push(statement);
      continue;
    }
    const declaration = statement.declaration as Node | null;
    if (!declaration) fail(`export { ${statement.specifiers.map((x: Node) => x.exported.name).join(', ')} } is a re-export; export each function where it is declared`);
    else if (declaration.type === 'TSInterfaceDeclaration' || declaration.type === 'TSTypeAliasDeclaration') types.push(statement);
    else if (declaration.type === 'FunctionDeclaration') functions.push({ name: declaration.id.name, value: declaration, declaration: true });
    else if (declaration.type === 'VariableDeclaration') {
      for (const declarator of declaration.declarations as Node[]) {
        if (declarator.id.type !== 'Identifier' || !declarator.init || !FUNCTION_VALUES.has(declarator.init.type)) {
          fail(`${declarator.id.name ?? 'a destructured value'} is not a function`);
        }
        functions.push({ name: declarator.id.name, value: declarator.init, declaration: false });
      }
    } else fail(`${declaration.id?.name ?? declaration.type} is not a function`);
  }

  const runtime = JSON.stringify(options.runtimeModule ?? RUNTIME);
  const out = new MagicString(code);
  if (!options.ssr) {
    const stubs = functions.map(
      ({ name }, index) => `export const ${name} = $$createServerReference(${JSON.stringify(serverFnId(options.filename, options.root, index))});`,
    );
    const kept = types.map((statement) => code.slice(statement.start, statement.end));
    out.overwrite(0, code.length, [`import { $$createServerReference } from ${runtime};`, ...kept, ...stubs].join('\n') + '\n');
  } else {
    for (const directive of program.directives as Node[]) {
      if (directive.value?.value === 'use server') out.remove(directive.start, directive.end);
    }
    functions.forEach(({ name, value, declaration }, index) => {
      const id = JSON.stringify(serverFnId(options.filename, options.root, index));
      out.appendLeft(value.start, declaration ? `const ${name} = $$registerServerFn(${id}, ` : `$$registerServerFn(${id}, `);
      out.appendRight(value.end, declaration ? ');' : ')');
    });
    out.prepend(`import { $$registerServerFn } from ${runtime};\n`);
  }
  return { code: out.toString(), map: out.generateMap({ source: options.filename, includeContent: true, hires: true }) };
}

/** Returns `{ code, map }`, or null when the source has no `"use server"`. */
export function transformServerFns(
  code: string,
  options: ServerFnOptions,
): { code: string; map: ReturnType<MagicString['generateMap']> } | null {
  if (!code.includes('use server')) return null;

  const ast = parse(code, {
    sourceType: 'module',
    plugins: ['jsx', 'typescript'],
    errorRecovery: true,
  });

  if (hasFileDirective(ast.program)) return transformServerFile(code, ast.program, options);

  const found: Array<{ fn: Node; directive: Node }> = [];
  findServerFns(ast.program, found);
  if (found.length === 0) return null;

  const helper = options.ssr ? '$$registerServerFn' : '$$createServerReference';
  const out = new MagicString(code);

  found.forEach(({ fn, directive: dir }, index) => {
    const id = serverFnId(options.filename, options.root, index);
    const declaration = fn.type === 'FunctionDeclaration';

    if (!options.ssr) {
      // The body never reaches the client: it is replaced, not emptied.
      const stub = `${helper}(${JSON.stringify(id)})`;
      out.overwrite(fn.start, fn.end, declaration ? `const ${fn.id.name} = ${stub};` : stub);
      return;
    }

    // Keep the body, drop the directive, wrap the function in its registration.
    out.remove(dir.start, dir.end);
    out.appendLeft(fn.start, declaration ? `const ${fn.id.name} = ${helper}(${JSON.stringify(id)}, ` : `${helper}(${JSON.stringify(id)}, `);
    out.appendRight(fn.end, declaration ? ');' : ')');
  });

  out.prepend(`import { ${helper} } from ${JSON.stringify(options.runtimeModule ?? RUNTIME)};\n`);

  return {
    code: out.toString(),
    map: out.generateMap({ source: options.filename, includeContent: true, hires: true }),
  };
}

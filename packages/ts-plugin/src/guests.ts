/**
 * A React component used as a tag in a Fluixi file that nothing wraps.
 *
 * Fluixi's JSX types accept a React component, since the compiler wraps the ones whose imports
 * come from `frameworks.react` (its files or its packages). One imported from anywhere else
 * typechecks and then fails in the browser. The app's config says which imports are wrapped; it
 * is read as written, and an entry that is not a literal turns the check off rather than guess.
 */
import type * as TS from 'typescript';
import { findConfig } from './rules.js';

export const GUEST_UNWRAPPED = 9201;

export interface ReactGuests {
  /** Globs as absolute patterns, the setup module included. */
  files: RegExp[];
  packages: string[];
  /** `frameworks.react.jsxHeader`: whether `fluixi dev` adds the JSX line to React's files. */
  header: boolean;
}

/** Where React's files are when the config does not say, as start reads it. */
const REACT_FILES = 'src/react/**';
const SETUP_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs'];

/** A glob, resolved from the config's folder, as a test on absolute paths. */
function globToRegExp(root: string, glob: string): RegExp {
  const parts: string[] = [];
  for (const part of `${root}/${glob}`.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.' && part !== '') parts.push(part);
  }
  const path = `/${parts.join('/')}`;
  let source = '';
  for (let i = 0; i < path.length; i++) {
    const c = path[i]!;
    if (c === '*' && path[i + 1] === '*') {
      source += path[i + 2] === '/' ? '(?:.*/)?' : '.*';
      i += path[i + 2] === '/' ? 2 : 1;
    } else if (c === '*') source += '[^/]*';
    else if (c === '?') source += '[^/]';
    else source += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${source}$`);
}

/** Strings of a literal, or undefined when it is not one string or a list of them. */
function strings(ts: typeof TS, node: TS.Expression): string[] | undefined {
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (!ts.isArrayLiteralExpression(node)) return undefined;
  const out: string[] = [];
  for (const element of node.elements) {
    if (!ts.isStringLiteralLike(element)) return undefined;
    out.push(element.text);
  }
  return out;
}

/**
 * What `frameworks.react` wraps, from the app's config, with start's conventions: `true` and an
 * entry without `files` take `src/react/**` (an entry with only packages, when that folder does
 * not exist, takes none), and the setup module is `setup` or `src/react.setup.*`. Null when the
 * entry cannot be read as written.
 */
export function reactGuests(ts: typeof TS, fileName: string, host: TS.ModuleResolutionHost): ReactGuests | null {
  const none: ReactGuests = { files: [], packages: [], header: false };
  const configPath = findConfig(fileName, host);
  const text = configPath && host.readFile(configPath);
  if (!configPath || !text) return none;
  const root = configPath.replace(/\/[^/]*$/, '');
  const config = ts.createSourceFile(configPath, text, ts.ScriptTarget.Latest, true);
  let react: TS.Expression | undefined;
  const search = (node: TS.Node): void => {
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && node.name.text === 'frameworks') {
      if (ts.isObjectLiteralExpression(node.initializer)) {
        for (const p of node.initializer.properties) {
          if (ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === 'react') react = p.initializer;
        }
      } else react = node.initializer;
      return;
    }
    ts.forEachChild(node, search);
  };
  search(config);
  if (!react) return none;
  let files: string[] | undefined;
  let packages: string[] = [];
  let setup: string | false | undefined;
  let header = true;
  if (react.kind === ts.SyntaxKind.TrueKeyword) files = undefined;
  else if (strings(ts, react)) files = strings(ts, react);
  else if (ts.isObjectLiteralExpression(react)) {
    for (const p of react.properties) {
      if (!ts.isPropertyAssignment(p) || !ts.isIdentifier(p.name)) continue;
      const name = p.name.text;
      if (name === 'files' || name === 'packages') {
        const values = strings(ts, p.initializer);
        if (!values) return null;
        if (name === 'files') files = values;
        else packages = values;
      } else if (name === 'setup') {
        if (p.initializer.kind === ts.SyntaxKind.FalseKeyword) setup = false;
        else if (ts.isStringLiteralLike(p.initializer)) setup = p.initializer.text;
        else return null;
      } else if (name === 'jsxHeader') {
        if (p.initializer.kind === ts.SyntaxKind.FalseKeyword) header = false;
        else if (p.initializer.kind !== ts.SyntaxKind.TrueKeyword) return null;
      }
    }
  } else return null;
  const hasFolder = host.directoryExists?.(`${root}/src/react`) ?? true;
  if (files === undefined && !(packages.length && !hasFolder)) files = [REACT_FILES];
  if (setup === undefined) setup = SETUP_EXTENSIONS.map((ext) => `src/react.setup${ext}`).find((f) => host.fileExists(`${root}/${f}`));
  const globs = [...(files ?? []), ...(setup ? [setup] : [])];
  return { files: globs.map((g) => globToRegExp(root, g)), packages, header };
}

/** Whether a call of `type` can return a React element: `{ type, props, key }`. */
function returnsReactElement(checker: TS.TypeChecker, type: TS.Type): boolean {
  return type.getCallSignatures().some((signature) => {
    const out = signature.getReturnType();
    const members = out.isUnion() ? out.types : [out];
    return members.some((m) => ['type', 'props', 'key'].every((name) => checker.getPropertyOfType(m, name)));
  });
}

interface UnwrappedTag {
  name: string;
  node: TS.JsxTagNameExpression;
}

/** React components used as tags in `sf` whose imports the compiler does not wrap. */
function unwrappedTags(ts: typeof TS, program: TS.Program, sf: TS.SourceFile, guests: ReactGuests): UnwrappedTag[] {
  const checker = program.getTypeChecker();
  const isWrapped = (specifier: string, file: string | undefined) =>
    /\.vue(\?|$)/.test(specifier) ||
    guests.packages.some((name) => specifier === name || specifier.startsWith(`${name}/`)) ||
    (file !== undefined && guests.files.some((re) => re.test(file)));
  const out: UnwrappedTag[] = [];
  const visit = (node: TS.Node): void => {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && ts.isIdentifier(node.tagName) && /^[A-Z]/.test(node.tagName.text)) {
      const symbol = checker.getSymbolAtLocation(node.tagName);
      const declaration = symbol?.declarations?.[0];
      const importDeclaration =
        declaration && (ts.isImportSpecifier(declaration) ? declaration.parent.parent.parent : ts.isImportClause(declaration) ? declaration.parent : undefined);
      if (symbol && importDeclaration && ts.isStringLiteral(importDeclaration.moduleSpecifier)) {
        const target = checker.getAliasedSymbol(symbol).declarations?.[0]?.getSourceFile().fileName;
        if (returnsReactElement(checker, checker.getTypeAtLocation(node.tagName)) && !isWrapped(importDeclaration.moduleSpecifier.text, target)) {
          out.push({ name: node.tagName.text, node: node.tagName });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** Whether `fileName` is a Fluixi file the check applies to: not a React file, not a dependency. */
function applies(fileName: string, guests: ReactGuests): boolean {
  return /\.[jt]sx$/.test(fileName) && !/[\\/]node_modules[\\/]/.test(fileName) && !guests.files.some((re) => re.test(fileName));
}

export function unwrappedGuestDiagnostics(ts: typeof TS, program: TS.Program, fileName: string, host: TS.ModuleResolutionHost): TS.Diagnostic[] {
  const sf = program.getSourceFile(fileName);
  if (!sf || sf.isDeclarationFile) return [];
  const guests = reactGuests(ts, fileName, host);
  if (!guests || !applies(fileName, guests)) return [];
  return unwrappedTags(ts, program, sf, guests).map(({ name, node }) => ({
    file: sf,
    start: node.getStart(sf),
    length: node.getWidth(sf),
    category: ts.DiagnosticCategory.Error,
    code: GUEST_UNWRAPPED,
    source: 'fluixi',
    messageText:
      `<${name}> is a React component, and nothing wraps its import: it would fail in the browser. ` +
      `Add its files to frameworks.react (or its package to frameworks.react.packages) in fluixi.config, or wrap it with fromReact.`,
  }));
}

/** "Wrap NAME with fromReact": a wrapper after the imports, and every tag of NAME renamed to it. */
export function wrapGuestFix(ts: typeof TS, program: TS.Program, fileName: string, position: number, host: TS.ModuleResolutionHost): TS.CodeFixAction | null {
  const sf = program.getSourceFile(fileName);
  const guests = sf && reactGuests(ts, fileName, host);
  if (!sf || !guests) return null;
  const tags = unwrappedTags(ts, program, sf, guests);
  const hit = tags.find(({ node }) => position >= node.getStart(sf) && position <= node.getEnd());
  if (!hit) return null;
  const taken = new Set<string>();
  const collect = (node: TS.Node): void => {
    if (ts.isIdentifier(node)) taken.add(node.text);
    ts.forEachChild(node, collect);
  };
  collect(sf);
  let wrapper = `Fx${hit.name}`;
  for (let n = 2; taken.has(wrapper); n++) wrapper = `Fx${hit.name}${n}`;

  const imports = sf.statements.filter(ts.isImportDeclaration);
  const after = imports.length ? imports[imports.length - 1]!.getEnd() : 0;
  const hasFromReact = imports.some(
    (d) => (d.moduleSpecifier as TS.StringLiteral).text === '@fluixi/react' && d.importClause?.namedBindings && ts.isNamedImports(d.importClause.namedBindings) && d.importClause.namedBindings.elements.some((e) => e.name.text === 'fromReact'),
  );
  const changes: TS.TextChange[] = [
    {
      span: { start: after, length: 0 },
      newText: `${after ? '\n' : ''}${hasFromReact ? '' : "import { fromReact } from '@fluixi/react';\n"}\nconst ${wrapper} = fromReact(${hit.name});\n`,
    },
  ];
  const rename = (node: TS.Node): void => {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxClosingElement(node)) && ts.isIdentifier(node.tagName) && node.tagName.text === hit.name) {
      changes.push({ span: { start: node.tagName.getStart(sf), length: node.tagName.getWidth(sf) }, newText: wrapper });
    }
    ts.forEachChild(node, rename);
  };
  rename(sf);
  return {
    fixName: 'fluixiWrapReact',
    description: `Wrap ${hit.name} with fromReact`,
    changes: [{ fileName, textChanges: changes }],
  };
}

import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import init from './index.js';
import { GUEST_UNWRAPPED } from './guests.js';
import { REACT_JSX_HEADER, REACT_JSX_LINE } from './react-header.js';

const ELEMENT = '{ type: "div", props: {}, key: null }';
const BASE: Record<string, string> = {
  '/app/jsx.d.ts': 'declare namespace JSX { interface IntrinsicElements { [name: string]: any } type Element = any }',
  '/app/modules.d.ts': `declare module '@acme/ui' { export function Dialog(): { type: unknown; props: unknown; key: unknown } }
declare module '@other/ui' { export function Dialog(): { type: unknown; props: unknown; key: unknown } }`,
  '/app/src/react/Card.tsx': `export function Card(props: { title: string }) { return ${ELEMENT}; }`,
  '/app/src/other/Widget.tsx': `export function Widget() { return ${ELEMENT}; }`,
  '/app/src/fluixi/Badge.tsx': 'export function Badge() { return document.createElement("b"); }',
};

function setup(config: string, files: Record<string, string>) {
  const all: Record<string, string> = { ...BASE, '/app/fluixi.config.ts': config, ...files };
  const host: ts.LanguageServiceHost = {
    getScriptFileNames: () => Object.keys(all),
    getScriptVersion: () => '1',
    getScriptSnapshot: (f) => (all[f] !== undefined ? ts.ScriptSnapshot.fromString(all[f]) : undefined),
    getCurrentDirectory: () => '/app',
    getCompilationSettings: () => ({ target: ts.ScriptTarget.Latest, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.Preserve, noEmit: true, strict: true, types: [] }),
    getDefaultLibFileName: (o) => ts.getDefaultLibFilePath(o),
    fileExists: (f) => all[f] !== undefined || ts.sys.fileExists(f),
    readFile: (f) => all[f] ?? ts.sys.readFile(f),
    readDirectory: ts.sys.readDirectory,
  };
  const languageService = ts.createLanguageService(host, ts.createDocumentRegistry());
  return (init as any)({ typescript: ts }).create({ languageService, languageServiceHost: host, project: {}, serverHost: {}, config: {} }) as ts.LanguageService;
}

const PAGE = `import { Card } from '../react/Card';
import { Widget } from '../other/Widget';
import { Badge } from '../fluixi/Badge';
import { Dialog } from '@acme/ui';
import { Dialog as Other } from '@other/ui';
export const page = () => <div><Card title="t" /><Widget /><Badge /><Dialog /><Other /><Widget></Widget></div>;
`;

function flagged(config: string, files: Record<string, string> = { '/app/src/routes/page.tsx': PAGE }, file = '/app/src/routes/page.tsx') {
  const ls = setup(config, files);
  const text = files[file] ?? BASE[file]!;
  return ls.getSemanticDiagnostics(file).filter((d) => d.code === GUEST_UNWRAPPED).map((d) => text.slice(d.start!, d.start! + d.length!));
}

describe('a React component used as a tag that nothing wraps', () => {
  const CONFIG = "export default { frameworks: { react: { files: 'src/react/**', packages: ['@acme/ui'] } } };";

  it('is reported, and the ones the compiler wraps are not', () => {
    expect(flagged(CONFIG)).toEqual(['Widget', 'Other', 'Widget']);
  });

  it('reads the short form of frameworks.react', () => {
    expect(flagged("export default { frameworks: { react: ['src/react/**'] } };")).toEqual(['Widget', 'Dialog', 'Other', 'Widget']);
  });

  it('reads react: true as src/react/**, as start does', () => {
    expect(flagged('export default { frameworks: { react: true } };')).toEqual(['Widget', 'Dialog', 'Other', 'Widget']);
    expect(flagged("export default { frameworks: { react: { packages: ['@acme/ui'] } } };")).toEqual(['Widget', 'Other', 'Widget']);
  });

  it('reports every React tag when the app names no React files', () => {
    expect(flagged('export default {};')).toEqual(['Card', 'Widget', 'Dialog', 'Other', 'Widget']);
  });

  it('stays quiet when the config is not written as literals', () => {
    expect(flagged("const files = 'src/react/**';\nexport default { frameworks: { react: files } };")).toEqual([]);
  });

  it('leaves the React files themselves alone', () => {
    const files = { '/app/src/react/Page.tsx': "import { Widget } from '../other/Widget';\nexport const p = () => <Widget />;" };
    expect(flagged(CONFIG, files, '/app/src/react/Page.tsx')).toEqual([]);
  });

  it('offers to wrap it, renaming every tag', () => {
    const ls = setup(CONFIG, { '/app/src/routes/page.tsx': PAGE });
    const start = PAGE.indexOf('<Widget />') + 1;
    const fixes = ls.getCodeFixesAtPosition('/app/src/routes/page.tsx', start, start + 6, [GUEST_UNWRAPPED], {}, {});
    const fix = fixes.find((f) => f.fixName === 'fluixiWrapReact')!;
    expect(fix.description).toBe('Wrap Widget with fromReact');
    let out = PAGE;
    for (const change of [...fix.changes[0]!.textChanges].sort((a, b) => b.span.start - a.span.start)) {
      out = out.slice(0, change.span.start) + change.newText + out.slice(change.span.start + change.span.length);
    }
    expect(out).toContain("import { fromReact } from '@fluixi/react';\n\nconst FxWidget = fromReact(Widget);\n");
    expect(out).toContain('<FxWidget /><Badge />');
    expect(out).toContain('<FxWidget></FxWidget>');
    expect(out).toContain('<Card title="t" />');
  });
});

describe("a React file TypeScript reads as Fluixi's", () => {
  const CONFIG = 'export default { frameworks: { react: true } };';
  const headerAt = (config: string, files: Record<string, string>, file: string) =>
    setup(config, files).getSemanticDiagnostics(file).filter((d) => d.code === REACT_JSX_HEADER).length;

  it('is reported in React files without a JSX line, the setup module included', () => {
    expect(headerAt(CONFIG, {}, '/app/src/react/Card.tsx')).toBe(1);
    expect(headerAt(CONFIG, { '/app/src/react.setup.tsx': 'export default () => null;' }, '/app/src/react.setup.tsx')).toBe(1);
  });

  it('leaves a file with its own JSX line, a Fluixi file and a plain .ts file alone', () => {
    const files = {
      '/app/src/react/Own.tsx': `${REACT_JSX_LINE}\nexport const Own = () => null;`,
      '/app/src/react/Emotion.tsx': '/** @jsxImportSource @emotion/react */\nexport const E = () => null;',
      '/app/src/react/Classic.tsx': '/** @jsx jsx */\nexport const C = () => null;',
      '/app/src/react/util.ts': 'export const one = 1;',
    };
    for (const file of Object.keys(files)) expect(headerAt(CONFIG, files, file), file).toBe(0);
    expect(headerAt(CONFIG, {}, '/app/src/fluixi/Badge.tsx')).toBe(0);
    expect(headerAt('export default {};', {}, '/app/src/react/Card.tsx')).toBe(0);
  });

  it('offers to add the line', () => {
    const ls = setup(CONFIG, {});
    const fixes = ls.getCodeFixesAtPosition('/app/src/react/Card.tsx', 0, 0, [REACT_JSX_HEADER], {}, {});
    expect(fixes.map((f) => f.changes)).toContainEqual([
      { fileName: '/app/src/react/Card.tsx', textChanges: [{ span: { start: 0, length: 0 }, newText: `${REACT_JSX_LINE}\n` }] },
    ]);
  });
});

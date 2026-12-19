/**
 * A React file without the line that tells TypeScript its JSX is React's.
 *
 * Vite compiles the files `frameworks.react` names as React without it, but TypeScript takes one
 * JSX setting per project, Fluixi's here, and reads the file's JSX as Fluixi's: every element
 * then fails to type. `fluixi dev` adds the line to such files; this reports one it has not
 * reached yet (the app was not running, or the editor's TypeScript cannot load the dev server's
 * change) and offers to add it.
 */
import type * as TS from 'typescript';
import { reactGuests } from './guests.js';

export const REACT_JSX_HEADER = 9202;
export const REACT_JSX_LINE = '/** @jsxImportSource react */';

/** Whether a leading comment of the file sets its JSX: `@jsxImportSource` or `@jsx`. */
export function hasJsxPragma(ts: typeof TS, text: string): boolean {
  const ranges = ts.getLeadingCommentRanges(text, 0) ?? [];
  return ranges.some((range) => /@jsx(?:ImportSource|Frag|Runtime)?\s/.test(text.slice(range.pos, range.end)));
}

/** Whether `fileName` is one of React's files that TypeScript reads as Fluixi's. */
export function lacksReactHeader(ts: typeof TS, program: TS.Program, fileName: string, host: TS.ModuleResolutionHost): boolean {
  if (!/\.[jt]sx$/.test(fileName)) return false;
  if (program.getCompilerOptions().jsxImportSource === 'react') return false;
  const sf = program.getSourceFile(fileName);
  if (!sf || hasJsxPragma(ts, sf.text)) return false;
  const guests = reactGuests(ts, fileName, host);
  return Boolean(guests?.files.some((re) => re.test(fileName.replace(/\\/g, '/'))));
}

export function reactHeaderDiagnostics(ts: typeof TS, program: TS.Program, fileName: string, host: TS.ModuleResolutionHost): TS.Diagnostic[] {
  if (!lacksReactHeader(ts, program, fileName, host)) return [];
  return [
    {
      file: program.getSourceFile(fileName),
      start: 0,
      length: 0,
      category: ts.DiagnosticCategory.Error,
      code: REACT_JSX_HEADER,
      source: 'fluixi',
      messageText:
        `This is one of React's files (frameworks.react), but TypeScript reads its JSX as Fluixi's. ` +
        `Add ${REACT_JSX_LINE} as its first line: fluixi dev adds it, or the quick fix here.`,
    },
  ];
}

export function reactHeaderFix(ts: typeof TS, program: TS.Program, fileName: string, host: TS.ModuleResolutionHost): TS.CodeFixAction | null {
  if (!lacksReactHeader(ts, program, fileName, host)) return null;
  return {
    fixName: 'fluixiReactJsxHeader',
    description: `Add ${REACT_JSX_LINE}`,
    changes: [{ fileName, textChanges: [{ span: { start: 0, length: 0 }, newText: `${REACT_JSX_LINE}\n` }] }],
  };
}

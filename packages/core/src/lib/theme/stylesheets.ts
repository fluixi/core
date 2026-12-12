/**
 * Where a stylesheet loaded on demand is served, by the name code imports it with
 * (`@fluixi-ui/skin-glass/styles.css`). Only the server that hosts the build knows: `@fluixi/start`
 * registers how to find out, from `stylesheets.json` after a build or from the dev server. Code
 * that needs a URL before any script has loaded it (the before-paint script of `createTheme`)
 * asks here; nothing registered, no URL, and the stylesheet arrives when its import runs.
 */

/** The URLs a stylesheet was built into, by the name it is imported with; none when unknown. */
export type StylesheetUrls = (specifier: string) => readonly string[];

let resolver: StylesheetUrls | null = null;

/** Registers how this server finds a stylesheet's URLs. `null` removes it. */
export function setStylesheetUrls(next: StylesheetUrls | null): void {
  resolver = next;
}

/** The URLs `specifier` was built into, or none. */
export function stylesheetUrls(specifier: string): readonly string[] {
  return resolver?.(specifier) ?? [];
}

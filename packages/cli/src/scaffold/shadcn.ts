import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ScaffoldError } from './auth.js';

/**
 * shadcn/ui in a Fluixi app: what `shadcn init` would write, for a project its CLI does not
 * recognise. Its components land in `src/react/ui`, React's folder: they compile as React, and
 * the dev server gives them the line that makes TypeScript read them as React. `shadcn add` works
 * from then on.
 */
export interface ShadcnSetup {
  written: string[];
  /** What the theme imports. `shadcn add` installs what each component imports, `cn` included. */
  dependencies: string[];
}

export const SHADCN_DEPENDENCIES = ['tw-animate-css'];

const COMPONENTS_JSON = (css: string) =>
  JSON.stringify(
    {
      $schema: 'https://ui.shadcn.com/schema.json',
      style: 'new-york',
      rsc: false,
      tsx: true,
      tailwind: { config: '', css, baseColor: 'neutral', cssVariables: true, prefix: '' },
      aliases: {
        components: '~/react',
        ui: '~/react/ui',
        utils: '~/react/lib/utils',
        lib: '~/react/lib',
        hooks: '~/react/hooks',
      },
      iconLibrary: 'lucide',
    },
    null,
    2,
  ) + '\n';

/** shadcn's neutral theme. Dark follows Fluixi's color scheme (`data-theme`), not a `.dark` class. */
const THEME = `
:root {
  --radius: 0.625rem;
  --background: oklch(1 0 0);
  --foreground: oklch(0.145 0 0);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.145 0 0);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.145 0 0);
  --primary: oklch(0.205 0 0);
  --primary-foreground: oklch(0.985 0 0);
  --secondary: oklch(0.97 0 0);
  --secondary-foreground: oklch(0.205 0 0);
  --muted: oklch(0.97 0 0);
  --muted-foreground: oklch(0.556 0 0);
  --accent: oklch(0.97 0 0);
  --accent-foreground: oklch(0.205 0 0);
  --destructive: oklch(0.577 0.245 27.325);
  --border: oklch(0.922 0 0);
  --input: oklch(0.922 0 0);
  --ring: oklch(0.708 0 0);
}

[data-theme='dark'] {
  --background: oklch(0.145 0 0);
  --foreground: oklch(0.985 0 0);
  --card: oklch(0.205 0 0);
  --card-foreground: oklch(0.985 0 0);
  --popover: oklch(0.205 0 0);
  --popover-foreground: oklch(0.985 0 0);
  --primary: oklch(0.922 0 0);
  --primary-foreground: oklch(0.205 0 0);
  --secondary: oklch(0.269 0 0);
  --secondary-foreground: oklch(0.985 0 0);
  --muted: oklch(0.269 0 0);
  --muted-foreground: oklch(0.708 0 0);
  --accent: oklch(0.269 0 0);
  --accent-foreground: oklch(0.985 0 0);
  --destructive: oklch(0.704 0.191 22.216);
  --border: oklch(1 0 0 / 10%);
  --input: oklch(1 0 0 / 15%);
  --ring: oklch(0.556 0 0);
}

@theme inline {
  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
}

@layer base {
  * {
    @apply border-border outline-ring/50;
  }
  body {
    @apply bg-background text-foreground;
  }
}
`;

function readJson(file: string): Record<string, any> | undefined {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

/**
 * Checks the app can take shadcn/ui and writes its setup. `react` says whether
 * `frameworks.react` is on, read by the caller from the loaded config.
 */
export function setupShadcn(root: string, options: { react: boolean; css?: string }): ShadcnSetup {
  const css = options.css ?? 'src/styles.css';
  if (existsSync(join(root, 'components.json'))) throw new ScaffoldError('components.json exists already: shadcn/ui is set up.');
  if (!options.react) throw new ScaffoldError('shadcn/ui is React: turn React on first, frameworks: { react: true } in fluixi.config.ts.');
  const pkg = readJson(join(root, 'package.json')) ?? {};
  const tailwind = pkg.dependencies?.tailwindcss ?? pkg.devDependencies?.tailwindcss;
  if (typeof tailwind !== 'string' || /^[~^]?[0-3]\./.test(tailwind)) {
    throw new ScaffoldError('shadcn/ui needs Tailwind CSS v4: create the app with --tailwind, or add tailwindcss 4 and @tailwindcss/vite.');
  }
  const cssFile = join(root, css);
  if (!existsSync(cssFile)) throw new ScaffoldError(`${css} does not exist: name the app's stylesheet with --css.`);
  // shadcn finds where an alias points through the tsconfig's paths.
  if (!/"~\/\*"\s*:/.test(readFileSync(join(root, 'tsconfig.json'), 'utf8'))) {
    throw new ScaffoldError(`tsconfig.json has no "~/*" path: add "paths": { "~/*": ["./src/*"] } to its compilerOptions.`);
  }

  const written: string[] = [];
  writeFileSync(join(root, 'components.json'), COMPONENTS_JSON(css));
  written.push('components.json');
  let sheet = readFileSync(cssFile, 'utf8');
  if (!sheet.includes('--color-background:')) {
    sheet = /@import ['"]tailwindcss['"];?\n/.test(sheet)
      ? sheet.replace(/(@import ['"]tailwindcss['"];?\n)/, `$1@import 'tw-animate-css';\n`)
      : `@import 'tw-animate-css';\n${sheet}`;
    writeFileSync(cssFile, sheet.trimEnd() + '\n' + THEME);
    written.push(css);
  }
  return { written, dependencies: SHADCN_DEPENDENCIES };
}

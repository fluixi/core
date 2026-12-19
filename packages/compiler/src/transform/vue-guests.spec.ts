/**
 * A Vue component imported into a Fluixi file and used as a tag: the compiler wraps it in
 * `fromVue`, eagerly, or through `deferred()` when the tag carries `load:`.
 */
import { describe, it, expect } from 'vitest';
import { transformTemplates } from './templates.js';

const OPTS = { format: 'jsx', runtimeModule: '@fluixi/dom' } as never;
const run = (code: string, extra: object = {}) => transformTemplates(code, 'a.tsx', { ...(OPTS as object), ...extra } as never)!;

describe('a Vue component used as a tag', () => {
  const SRC = "import Panel from './Panel.vue';\nexport function App() { return <Panel title=\"t\" />; }";

  it('renders through fromVue', () => {
    const code = run(SRC).code;
    expect(code).toContain('import { fromVue as _fxFromVue } from "@fluixi/vue";');
    expect(code).toContain('const Panel$fx = _fxFromVue(Panel);');
    expect(code).toMatch(/createComponent\(Panel\$fx/);
    expect(code).not.toMatch(/createComponent\(Panel[,)]/);
    expect(code).toContain("import Panel from './Panel.vue';");
  });

  it('wraps once for every use', () => {
    const code = run("import Panel from './Panel.vue';\nexport const A = () => <div><Panel /><Panel /></div>;").code;
    expect(code.match(/_fxFromVue\(Panel\)/g)).toHaveLength(1);
  });

  it('leaves a value use the Vue component', () => {
    const code = run("import Panel from './Panel.vue';\nexport const raw = Panel;\nexport const A = () => <Panel />;").code;
    expect(code).toContain('export const raw = Panel;');
    expect(code).toMatch(/createComponent\(Panel\$fx/);
  });

  it('leaves a file with no Vue tag alone', () => {
    const code = run("import Panel from './Panel.vue';\nimport { Card } from './Card';\nexport const A = () => <Card panel={Panel} />;").code;
    expect(code).not.toContain('fromVue');
    expect(code).toMatch(/createComponent\(Card/);
  });

  it('defers it with load:, adapting the module when it arrives', () => {
    const code = run("import Panel from './Panel.vue';\nexport const A = () => <Panel load:visible />;").code;
    expect(code).not.toContain("import Panel from './Panel.vue'");
    expect(code).toContain('const Panel$fx = deferred(() => import("./Panel.vue"), { strategy: { kind: "visible" }, export: "default", adapt: _fxFromVue });');
    expect(code).toContain('import { fromVue as _fxFromVue } from "@fluixi/vue";');
  });

  it('keeps it eager when another use in the file has no load:', () => {
    const code = run("import Panel from './Panel.vue';\nexport const A = () => <div><Panel load:idle /><Panel /></div>;").code;
    expect(code).toContain("import Panel from './Panel.vue';");
    expect(code).toContain('const Panel$fx = _fxFromVue(Panel);');
    expect(code).not.toContain('deferred(');
  });

  it('keeps the import when the name is also a value, and says why', () => {
    const out = run("import Panel from './Panel.vue';\nexport const raw = Panel;\nexport const A = () => <Panel load:idle />;");
    expect(out.code).toContain("import Panel from './Panel.vue';");
    expect(out.code).toContain('const Panel$fx = _fxFromVue(Panel);');
    expect(out.loadDiagnostics?.[0]?.message).toMatch(/Panel is used as a value/);
  });

  it('ships no code for load:never in a browser build', () => {
    const code = run("import Panel from './Panel.vue';\nexport const A = () => <Panel load:never />;", { ssr: false }).code;
    expect(code).toContain('const Panel$fx = deferred(null,');
    expect(code).not.toContain('Panel.vue');
  });

  it('does not take over a name the file declares as Panel$fx', () => {
    const out = run("import Panel from './Panel.vue';\nconst Panel$fx = 1;\nexport const A = () => <Panel />;");
    expect(out.code).toMatch(/const Panel\$fx2 = _fxFromVue\(Panel\);/);
  });
});

describe('a Vue component with load:never beside an eager use', () => {
  it('stays eager and says so', () => {
    const out = run("import Panel from './Panel.vue';\nexport const A = () => <div><Panel load:never /><Panel /></div>;");
    expect(out.code).toContain('const Panel$fx = _fxFromVue(Panel);');
    expect(out.loadDiagnostics?.[0]?.message).toMatch(/also rendered without load:/);
  });
});

describe('a Vue component in an html template', () => {
  const run = (code: string) => transformTemplates(code, 'a.tsx', { ...(OPTS as object), format: 'both' } as never)!;

  it('keeps its name and imports @fluixi/vue, which registers the adapter that renders it', () => {
    const code = run("import { html } from '@fluixi/core';\nimport Panel from './Panel.vue';\nexport const A = () => html`<Panel title=\"t\" />`;").code;
    expect(code).toContain('import "@fluixi/vue";');
    expect(code).toMatch(/createComponent\(Panel[,)]/);
    expect(code).not.toContain('Panel$fx');
  });

  it('defers it with load:, adapting the module when it arrives', () => {
    const code = run("import { html } from '@fluixi/core';\nimport Panel from './Panel.vue';\nexport const A = () => html`<Panel load:idle />`;").code;
    expect(code).toContain('const Panel = deferred(() => import("./Panel.vue"), { strategy: { kind: "idle" }, export: "default", adapt: _fxFromVue });');
    expect(code).toContain('import { fromVue as _fxFromVue } from "@fluixi/vue";');
    expect(code).not.toContain('import "@fluixi/vue";');
  });

  it('imports the package once when JSX in the file also uses it', () => {
    const code = run("import { html } from '@fluixi/core';\nimport Panel from './Panel.vue';\nexport const A = () => html`<Panel />`;\nexport const B = () => <Panel />;").code;
    expect(code.match(/@fluixi\/vue/g)).toHaveLength(1);
  });
});

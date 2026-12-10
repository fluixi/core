// @vitest-environment node
/**
 * A light DOM element rendered on the server: its content goes out inside its tag, with the
 * props that have no attribute form carried for the client.
 */
import { describe, it, expect, vi } from 'vitest';
// What renders elements on a server, as an app's server entry imports it.
import './server.js';

describe('an element rendered on the server', () => {
  it('renders its content inside its tag, from attributes and object props', async () => {
    const { typedElement, prop, defineCustomElement } = await import('./index.js');
    const { createNativeElement, insert, spread } = await import('@fluixi/dom');
    const { renderToString } = await import('@fluixi/dom/server');
    // What compiled JSX does: create the element, then insert its (reactive) children.
    const h = (tag: string, children: unknown) => {
      const node = createNativeElement(tag);
      insert(node, children as never);
      return node;
    };

    class Deals extends typedElement({ heading: prop.string(''), items: prop.object<string[]>([]) }) {
      protected override render(): unknown {
        return [h('h2', () => this.heading), h('ul', () => this.items.map((item) => h('li', item)))];
      }
    }
    defineCustomElement('fx-ssr-deals', Deals);

    const out = renderToString(() => {
      const section = createNativeElement('section');
      const deals = createNativeElement('fx-ssr-deals');
      spread({ element: deals, props: { heading: 'Pipeline', items: ['Maison Ndiaye', 'Keur Tech'] } });
      section.appendChild(deals);
      return section;
    }, { hydrationKeys: false });

    expect(out).toContain('<h2>Pipeline</h2>');
    expect(out).toContain('<li>Maison Ndiaye</li><li>Keur Tech</li>');
    expect(out).toContain('data-fx-ssr');
    expect(out).toMatch(/data-fx-props="\{&quot;items&quot;:\[&quot;Maison Ndiaye&quot;,&quot;Keur Tech&quot;\]\}"/);
  });

  it('renders again with props that settle during an async render, and carries the final ones', async () => {
    const { typedElement, prop, defineCustomElement } = await import('./index.js');
    const { createNativeElement, insert, spread } = await import('@fluixi/dom');
    const { renderToStringAsync } = await import('@fluixi/dom/server');
    const { createResource } = await import('@fluixi/reactive/signal');
    const h = (tag: string, children: unknown) => {
      const node = createNativeElement(tag);
      insert(node, children as never);
      return node;
    };
    class Chooser extends typedElement({ heading: prop.string(''), items: prop.object<string[]>([]) }) {
      protected override render(): unknown {
        return [h('h2', () => this.heading), h('ul', () => this.items.map((item) => h('li', item)))];
      }
    }
    defineCustomElement('fx-ssr-chooser', Chooser);

    const out = await renderToStringAsync(() => {
      // Route data: empty when the element is first rendered, there once the fetch settles.
      const [memberships] = createResource(async () => ['admin tabaxal', 'org 1']);
      const chooser = createNativeElement('fx-ssr-chooser');
      spread({
        element: chooser,
        props: {
          heading: () => ((memberships() ?? []).length > 1 ? 'Several' : 'One'),
          items: () => memberships() ?? [],
        },
        isCustomElement: true,
        accessors: ['heading', 'items'],
      });
      const section = createNativeElement('section');
      section.appendChild(chooser);
      return section;
    }, { hydrationKeys: false });

    expect(out).toContain('<h2>Several</h2>');
    expect(out).toMatch(/<li[^>]*>admin tabaxal<\/li><li[^>]*>org 1<\/li>/);
    expect(out).toMatch(/data-fx-props="\{&quot;items&quot;:\[&quot;admin tabaxal&quot;,&quot;org 1&quot;\]\}"/);
  });

  it('puts what render() writes to its host into the server HTML', async () => {
    const { HTMLReactiveElement, defineCustomElement } = await import('./index.js');
    const { createNativeElement } = await import('@fluixi/dom');
    const { renderToString } = await import('@fluixi/dom/server');
    const { effect } = await import('@fluixi/reactive/signal');

    class Themed extends HTMLReactiveElement {
      protected override render(): unknown {
        effect(() => {
          this.dataset.theme = 'dark';
          this.style.setProperty('--accent', 'teal');
          this.toggleAttribute('ready', true);
        });
        this.internals.setFormValue('3');
        this.internals.states.add('rated');
        return null;
      }
    }
    defineCustomElement('fx-ssr-themed', Themed);

    const out = renderToString(() => createNativeElement('fx-ssr-themed'), { hydrationKeys: false });
    expect(out).toContain('data-theme="dark"');
    expect(out).toMatch(/style="--accent: ?teal;?"/);
    expect(out).toContain('ready=""');
  });

  it('reads a context the app provides around it', async () => {
    const { typedElement, defineCustomElement } = await import('./index.js');
    const { createNativeElement, insert } = await import('@fluixi/dom');
    const { renderToString } = await import('@fluixi/dom/server');
    const { createContext, useContext } = await import('@fluixi/reactive/signal');
    const Accent = createContext('ink', 'accent');

    class Badge extends typedElement({}) {
      protected override render(): unknown {
        return () => `accent: ${useContext(Accent)}`;
      }
    }
    defineCustomElement('fx-ssr-accent', Badge);

    const out = renderToString(
      () =>
        Accent.Provider({
          value: 'saffron',
          get children() {
            // Created inside the provider, attached and rendered afterwards.
            const section = createNativeElement('section');
            const badge = createNativeElement('fx-ssr-accent');
            insert(section, badge as never);
            return section;
          },
        }),
      { hydrationKeys: false },
    );
    expect(out).toContain('accent: saffron');
  });

  it('renders an element from a second copy of the package (a dev reload), with the renderer of the first copy', async () => {
    await import('./index.js'); // the first copy registers the renderer
    vi.resetModules();
    const second = await import('./index.js');
    const { createNativeElement, insert, spread } = await import('@fluixi/dom');
    const { renderToString } = await import('@fluixi/dom/server');

    class Badge extends second.typedElement({ label: second.prop.string('') }) {
      protected override render(): unknown {
        const node = createNativeElement('span');
        insert(node, () => this.label);
        return node;
      }
    }
    second.defineCustomElement('fx-ssr-badge', Badge);

    const out = renderToString(() => {
      const wrap = createNativeElement('div');
      const badge = createNativeElement('fx-ssr-badge');
      spread({ element: badge, props: { label: 'Nouveau' } });
      wrap.appendChild(badge);
      return wrap;
    }, { hydrationKeys: false });
    expect(out).toContain('<span>Nouveau</span>');
  });

  it('leaves a tag no element is defined for as it is', async () => {
    const { createNativeElement } = await import('@fluixi/dom');
    const { renderToString } = await import('@fluixi/dom/server');
    const out = renderToString(() => {
      const section = createNativeElement('section');
      section.appendChild(createNativeElement('fx-ssr-unknown'));
      return section;
    }, { hydrationKeys: false });
    expect(out).toBe('<section><fx-ssr-unknown></fx-ssr-unknown></section>');
  });

  it('carries only props that survive JSON, and leaves class instances to hydration', async () => {
    const { typedElement, prop, defineCustomElement } = await import('./index.js');
    const { createNativeElement, spread } = await import('@fluixi/dom');
    const { renderToString } = await import('@fluixi/dom/server');
    class Schema {
      get shape() {
        return { email: true };
      }
    }
    class Form extends typedElement({ schema: prop.any<unknown>(undefined), options: prop.object<{ value: string }[]>([]) }) {
      protected override render(): unknown {
        return null;
      }
    }
    defineCustomElement('fx-ssr-schema-form', Form);

    const out = renderToString(() => {
      const form = createNativeElement('fx-ssr-schema-form');
      spread({ element: form, props: { schema: new Schema(), options: [{ value: 'fr' }] } });
      return form;
    }, { hydrationKeys: false });

    expect(out).toContain('data-fx-props="{&quot;options&quot;:[{&quot;value&quot;:&quot;fr&quot;}]}"');
    expect(out).not.toContain('&quot;schema&quot;');
  });
});

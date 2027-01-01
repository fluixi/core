import { createElement as h, useId } from 'react';
import { renderToString } from 'react-dom/server';
import { createComponent, createNativeElement, insert } from '@fluixi/dom';
import { renderToStringAsync } from '@fluixi/dom/server';
import { fromReact } from './from-react.js';
import { toReact } from './to-react.js';

function Card(props: { title: string; onOpen?: () => void }) {
  const id = useId();
  return h('article', { 'aria-labelledby': id }, h('h2', { id }, props.title));
}

describe('fromReact in a Node server render', () => {
  it('writes the guest markup in the boundary, escaped by React', async () => {
    const FxCard = fromReact(Card);
    const html = await renderToStringAsync(() =>
      createComponent(FxCard, { title: '<b>&', onOpen: () => {} }),
    );
    expect(html).toMatch(/^<fluixi-boundary [^>]*data-fx-ssr=""[^>]*style="display:contents"/);
    expect(html).toContain('&lt;b&gt;&amp;</h2></article></fluixi-boundary>');
  });

  it('gives the component a class under the name React uses', async () => {
    const Box = fromReact((props: { className?: string }) => h('p', props)) as (props: object) => Node;
    const render = (props: object) => renderToStringAsync(() => createComponent(Box, props));
    expect(await render({ class: 'a' })).toContain('<p class="a">');
    expect(await render({ className: 'b' })).toContain('<p class="b">');
    expect(await render({ class: 'a', className: 'b' })).toContain('<p class="b"');
  });

  it('keeps two requests apart when they render at once', async () => {
    const FxCard = fromReact(Card);
    const [a, b] = await Promise.all(
      ['first', 'second'].map((title) => renderToStringAsync(() => createComponent(FxCard, { title }))),
    );
    expect(a).toContain('>first</h2>');
    expect(a).not.toContain('second');
    expect(b).toContain('>second</h2>');
  });
});

function Label(props: { text: string }) {
  const span = createNativeElement('span');
  insert(span, () => props.text);
  return span;
}

describe('toReact in a Node server render', () => {
  it('renders the markup, escaped, once the renderer is installed', async () => {
    const { installServerRenderer } = await import('@fluixi/dom/server');
    installServerRenderer();
    const FxLabel = toReact(Label);
    const html = renderToString(h(FxLabel, { text: '<i>&' }));
    expect(html).toMatch(/^<fluixi-boundary style="display:contents" data-fx-ssr=""><span[^>]*>&lt;i&gt;&amp;<\/span><\/fluixi-boundary>$/);
  });

  it('renders Fluixi inside React inside a Fluixi page', async () => {
    const FxLabel = toReact(Label);
    const Inner = fromReact((props: { text: string }) => h('p', null, h(FxLabel, { text: props.text })));
    const html = await renderToStringAsync(() => createComponent(Inner, { text: 'deep' }));
    expect(html).toMatch(/<fluixi-boundary [^>]*data-fx-ssr[^>]*><p><fluixi-boundary [^>]*data-fx-ssr=""><span[^>]*>deep<\/span><\/fluixi-boundary><\/p><\/fluixi-boundary>/);
  });
});

import { createElement as h, useId } from 'react';
import { createComponent } from '@fluixi/dom';
import { renderToStringAsync } from '@fluixi/dom/server';
import { fromReact } from './from-react.js';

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

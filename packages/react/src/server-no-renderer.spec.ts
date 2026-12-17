import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { createNativeElement, insert } from '@fluixi/dom';
import { toReact } from './to-react.js';

function Label(props: { text: string }) {
  const span = createNativeElement('span');
  insert(span, () => props.text);
  return span;
}

// Its own file: nothing here installs Fluixi's server renderer.
describe('toReact on a server that never installed the renderer', () => {
  it('warns once and leaves the component to the client', () => {
    const FxLabel = toReact(Label);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const html = renderToString(h('div', null, h(FxLabel, { text: 'a' }), h(FxLabel, { text: 'b' })));
    expect(html).toBe(
      '<div><fluixi-boundary style="display:contents"></fluixi-boundary>' +
        '<fluixi-boundary style="display:contents"></fluixi-boundary></div>',
    );
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('installServerRenderer()');
    warn.mockRestore();
  });
});

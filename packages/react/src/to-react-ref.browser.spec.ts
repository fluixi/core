import { act, createElement as h, createRef, version } from 'react';
import { createRoot } from 'react-dom/client';
import { createNativeElement, spread } from '@fluixi/dom';
import { container } from '../test/fixtures.js';
import { toReact } from './to-react.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A Fluixi field that spreads what it is not using onto its input, ref included. */
function Field(props: Record<string, unknown>) {
  const input = createNativeElement('input');
  spread({ element: input, props });
  return input;
}

const refAsProp = Number(version.split('.')[0]) >= 19;

describe('a React ref on a toReact component', () => {
  it.runIf(refAsProp)('reaches the element the component spreads it on, callback or object', async () => {
    const FxField = toReact(Field);
    const object = createRef<HTMLInputElement>();
    let called: Element | null = null;
    const root = createRoot(container());
    await act(async () => {
      root.render(h('form', null, h(FxField, { name: 'a', ref: object }), h(FxField, { name: 'b', ref: (el: Element | null) => void (called = el ?? called) })));
    });
    expect(object.current).toBeInstanceOf(HTMLInputElement);
    expect(object.current!.name).toBe('a');
    expect((called as HTMLInputElement | null)?.name).toBe('b');
    object.current!.focus();
    expect(document.activeElement).toBe(object.current);
    await act(async () => root.unmount());
  });

  it.runIf(!refAsProp)('is React 18 own and does not reach the component', async () => {
    const FxField = toReact(Field);
    const object = createRef<HTMLInputElement>();
    const root = createRoot(container());
    await act(async () => {
      root.render(h(FxField, { name: 'a', ref: object } as never));
    });
    expect(object.current).toBeNull();
    await act(async () => root.unmount());
  });
});

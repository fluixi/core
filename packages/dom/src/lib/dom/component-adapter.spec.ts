// @vitest-environment jsdom
/**
 * A component of another framework reaching `createComponent` as a value: rendered through the
 * adapter that recognises it, or refused in development when none does.
 */
import { describe, it, expect } from 'vitest';
import { createRoot } from '@fluixi/reactive/signal';
import { createComponent, registerComponentAdapter, insert } from './index.js';

const guest = { kind: 'test-guest', label: 'guest' };
const wrapped = (props: { suffix: string }) => Object.assign(document.createElement('p'), { textContent: `guest ${props.suffix}` });
registerComponentAdapter((value) => ((value as { kind?: string }).kind === 'test-guest' ? wrapped : undefined));

const render = (value: unknown) => {
  const host = document.createElement('div');
  createRoot(() => insert(host, createComponent(value as never, { suffix: 'ok' }) as never));
  return host;
};

describe('a component value of another framework', () => {
  it('renders through the adapter that recognises it', () => {
    expect(render(guest).textContent).toBe('guest ok');
  });

  it('leaves Fluixi components alone', () => {
    expect(render((p: { suffix: string }) => `fluixi ${p.suffix}`).textContent).toBe('fluixi ok');
  });

  it('names the package when a Vue component has no adapter', () => {
    expect(() => render({ setup: () => () => null })).toThrow(/Vue component reached Fluixi as a value.*@fluixi\/vue/);
  });

  it('registers an adapter once', () => {
    let calls = 0;
    const counting = (value: object) => ((value as { kind?: string }).kind === 'counted' ? (calls++, wrapped) : undefined);
    registerComponentAdapter(counting);
    registerComponentAdapter(counting);
    render({ kind: 'counted' });
    expect(calls).toBe(1);
  });
});

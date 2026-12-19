// @vitest-environment jsdom
/**
 * `deferred()` with `adapt`: the loaded export is a component of another framework, made a
 * Fluixi component once its module arrives.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { createRoot } from '@fluixi/reactive/signal';
import { insert } from '@fluixi/dom';
import { ensureIntegration } from './component.js';
import { deferred } from './deferred.js';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
beforeAll(() => ensureIntegration());

/** Stands in for a Vue component: an object, not a function. */
const guest = { name: 'Panel', label: 'from the guest' };
const adapt = (component: unknown) => (props: { suffix: string }) =>
  Object.assign(document.createElement('p'), { textContent: `${(component as typeof guest).label} ${props.suffix}` });

function mount(options: Parameters<typeof deferred>[1], module: Record<string, unknown>) {
  const Lazy = deferred(() => Promise.resolve(module), options);
  const host = document.createElement('div');
  createRoot(() => insert(host, (Lazy as (p: object) => unknown)({ suffix: 'ok' }) as never));
  return host;
}

describe('deferred() with adapt', () => {
  it('renders the adapted export', async () => {
    const host = mount({ strategy: { kind: 'eager' }, adapt }, { default: guest });
    await tick(5);
    expect(host.textContent).toBe('from the guest ok');
  });

  it('adapts a named export', async () => {
    const host = mount({ strategy: { kind: 'eager' }, export: 'Panel', adapt }, { Panel: guest });
    await tick(5);
    expect(host.textContent).toBe('from the guest ok');
  });

  it('adapts the module once, however often it renders', async () => {
    let calls = 0;
    const counted = (component: unknown) => (calls++, adapt(component));
    const Lazy = deferred(() => Promise.resolve({ default: guest }), { strategy: { kind: 'eager' }, adapt: counted });
    for (let i = 0; i < 3; i++) createRoot(() => insert(document.createElement('div'), (Lazy as (p: object) => unknown)({ suffix: 'ok' }) as never));
    await tick(5);
    expect(calls).toBe(1);
  });

  it('still refuses a missing export', async () => {
    const Lazy = deferred(() => Promise.resolve({}), { strategy: { kind: 'eager' }, adapt });
    await expect(Lazy.preload()).rejects.toThrow(/no 'default' export/);
  });
});

describe('deferred() given a component object, without adapt', () => {
  it('renders it through the adapter registered for it', async () => {
    const { registerComponentAdapter } = await import('@fluixi/dom');
    const marked = { kind: 'registered-guest' };
    registerComponentAdapter((value) => ((value as { kind?: string }).kind === 'registered-guest' ? adapt(guest) : undefined));
    const host = mount({ strategy: { kind: 'eager' } }, { default: marked });
    await tick(5);
    expect(host.textContent).toBe('from the guest ok');
  });
});

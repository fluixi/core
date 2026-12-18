// @vitest-environment jsdom
/** `boundary` hosts another framework's component: mount once, update in place, unmount once. */
import { afterEach, describe, expect, it } from 'vitest';
import { ErrorBoundary, FOREIGN_ATTRIBUTE, insert } from '@fluixi/dom';
import { createRoot, signal } from '@fluixi/reactive';
import { BOUNDARY_TAG, SLOT_ATTRIBUTE, boundary, type Placement, type Renderer, type Target } from './index.js';

const tick = () => new Promise((resolve) => setTimeout(resolve));

/** A guest framework in a few lines: renders `label` into an <output>, children after it. */
function guest(placement: Placement) {
  const log = { mounts: 0, updates: [] as unknown[], unmounts: 0, report: (_: unknown) => {} };
  const renderer: Renderer<(props: any) => string> = {
    name: 'guest',
    placement,
    mount(target: Target, component, props, { slots, onError }) {
      log.mounts++;
      log.report = onError;
      const out = document.createElement('output');
      out.textContent = component(props);
      const nodes: Node[] = [out, ...(slots.default ? [slots.default] : [])];
      if (target instanceof Element) target.append(...nodes);
      else for (const node of nodes) target.parent.insertBefore(node, target.before);
      return {
        update(next) { log.updates.push(next); out.textContent = component(next); },
        unmount() { log.unmounts++; for (const node of nodes) (node as ChildNode).remove(); },
      };
    },
  };
  return { renderer, log };
}

function setup(view: () => unknown) {
  const container = document.createElement('div');
  document.body.append(container);
  let dispose!: () => void;
  createRoot((d) => { dispose = d; insert(container, view() as never); });
  return { container, dispose };
}

afterEach(() => { document.body.textContent = ''; });

describe('boundary', () => {
  it('mounts an element guest once in a foreign-marked <fluixi-boundary>', async () => {
    const { renderer, log } = guest('element');
    const Card = boundary<(p: { label: string }) => string, { label: string }>(renderer, (p) => `card ${p.label}`);
    const { container } = setup(() => Card({ label: 'a' }));
    await tick();
    const host = container.querySelector(BOUNDARY_TAG)!;
    expect(host.hasAttribute(FOREIGN_ATTRIBUTE)).toBe(true);
    expect(host.querySelector('output')?.textContent).toBe('card a');
    expect(log.mounts).toBe(1);
  });

  it('sends prop changes as updates, without remounting', async () => {
    const { renderer, log } = guest('element');
    const Card = boundary<(p: { label: string }) => string, { label: string }>(renderer, (p) => p.label);
    const label = signal('a');
    const { container } = setup(() => Card({ get label() { return label(); } }));
    await tick();
    label.set('b');
    await tick();
    expect(container.querySelector('output')?.textContent).toBe('b');
    expect(log.mounts).toBe(1);
    expect(log.updates).toEqual([{ label: 'b' }]);
  });

  it('unmounts once on dispose and drops later updates', async () => {
    const { renderer, log } = guest('element');
    const Card = boundary<(p: { label: string }) => string, { label: string }>(renderer, (p) => p.label);
    const label = signal('a');
    const { dispose } = setup(() => Card({ get label() { return label(); } }));
    await tick();
    dispose();
    dispose();
    label.set('b');
    await tick();
    expect(log.unmounts).toBe(1);
    expect(log.updates).toEqual([]);
  });

  it('places a range guest beside its siblings, with no element', async () => {
    const { renderer } = guest('range');
    const Item = boundary<(p: object) => string>(renderer, () => 'guest');
    const { container } = setup(() => [document.createElement('i'), Item({}), document.createElement('b')]);
    await tick();
    expect([...container.children].map((el) => el.localName)).toEqual(['i', 'output', 'b']);
    expect(container.querySelector(BOUNDARY_TAG)).toBeNull();
  });

  it('renders the element anyway with container: boundary', async () => {
    const { renderer } = guest('range');
    const Item = boundary<(p: object) => string>(renderer, () => 'guest', { container: 'boundary' });
    const { container } = setup(() => Item({}));
    await tick();
    expect(container.querySelector(`${BOUNDARY_TAG} > output`)).not.toBeNull();
  });

  it('hands Fluixi children to the guest as a slot it places, still reactive', async () => {
    const { renderer } = guest('element');
    const Card = boundary<(p: object) => string>(renderer, () => 'card');
    const text = signal('one');
    const { container } = setup(() => Card({ get children() { return text(); } }));
    await tick();
    text.set('two');
    await tick();
    expect(container.querySelector(`${BOUNDARY_TAG} > ${BOUNDARY_TAG}[${SLOT_ATTRIBUTE}]`)?.textContent).toBe('two');
  });

  it('reports a guest error to an ErrorBoundary in another guest\'s children, once', async () => {
    const { renderer, log } = guest('element');
    const reports: ((error: unknown) => void)[] = [];
    const mount = renderer.mount;
    renderer.mount = (target, component, props, options) => {
      reports.push(options.onError);
      return mount(target, component, props, options);
    };
    const Card = boundary<(p: object) => string, { children?: unknown }>(renderer, () => 'card');
    const { container } = setup(() => Card({
      get children() {
        return ErrorBoundary({
          fallback: (error: unknown) => `failed: ${(error as Error).message}`,
          get children() { return Card({}); },
        } as never);
      },
    }));
    await tick();
    expect(log.mounts).toBe(2);
    // The inner guest mounts first.
    reports[0](new Error('guest broke'));
    await tick();
    expect(container.textContent).toBe('cardfailed: guest broke');
    expect(log.mounts).toBe(2);
  });

  it('reports a guest error to the nearest ErrorBoundary', async () => {
    const { renderer, log } = guest('element');
    const Card = boundary<(p: object) => string>(renderer, () => 'card');
    const { container } = setup(() => ErrorBoundary({
      fallback: (error: unknown) => `failed: ${(error as Error).message}`,
      get children() { return Card({}); },
    } as never));
    await tick();
    log.report(new Error('guest broke'));
    await tick();
    expect(container.textContent).toBe('failed: guest broke');
  });

  it('unmounts the guest when the fallback replaces it', async () => {
    const { renderer, log } = guest('element');
    const Card = boundary<(p: object) => string>(renderer, () => 'card');
    setup(() => ErrorBoundary({ fallback: 'failed', get children() { return Card({}); } } as never));
    await tick();
    log.report(new Error('guest broke'));
    await tick();
    expect(log.unmounts).toBe(1);
  });
});

describe('guest hosts', () => {
  it('hands a guest inside another guest of its framework the outer one\'s host', async () => {
    const parents: unknown[] = [];
    const hosts: object[] = [];
    const { renderer } = guest('element');
    const mount = renderer.mount;
    renderer.createHost = () => {
      const host = { n: hosts.length };
      hosts.push(host);
      return host;
    };
    renderer.mount = (target, component, props, options) => {
      parents.push(options.parent);
      return mount(target, component, props, options);
    };
    const Card = boundary<(p: { label: string }) => string, { label: string; children?: unknown }>(renderer, (p) => p.label);
    const { container } = setup(() =>
      Card({
        label: 'outer',
        get children() {
          const p = document.createElement('p');
          insert(p, () => Card({ label: 'inner' }));
          return p;
        },
      }),
    );
    await tick();
    expect(container.querySelectorAll('output')).toHaveLength(2);
    expect(hosts).toHaveLength(1);
    expect(parents).toEqual([hosts[0], undefined]);
  });
});

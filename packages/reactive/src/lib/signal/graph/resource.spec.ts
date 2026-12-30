import { describe, it, expect, vi, afterEach } from 'vitest';
import { createResource } from './resource.js';
import { createSignal, onCleanup } from './compat.js';
import { setResourceIdSource, setServerDataGetter } from '../signal.js';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

afterEach(() => {
  setResourceIdSource(null);
  setServerDataGetter(null);
});

describe('resource port: async fetch', () => {
  it('loading -> ready with the resolved value', async () => {
    const [data] = createResource(() => Promise.resolve('hello'));
    expect(data.loading).toBe(true);
    expect(data.latest).toBeUndefined();
    await tick();
    expect(data.loading).toBe(false);
    expect(data.latest).toBe('hello');
    expect(data.state).toBe('ready');
  });

  it('captures fetch errors', async () => {
    const [data] = createResource(() => Promise.reject(new Error('nope')));
    await tick();
    expect(data.state).toBe('errored');
    expect((data.error as Error).message).toBe('nope');
  });

  it('refetch re-runs the fetcher', async () => {
    let n = 0;
    const [data, { refetch }] = createResource(() => Promise.resolve(++n));
    await tick();
    expect(data.latest).toBe(1);
    refetch();
    await tick();
    expect(data.latest).toBe(2);
  });

  it('source-driven: changing the source refetches with the new key', async () => {
    const [id, setId] = createSignal(1);
    const fetcher = vi.fn((k: number) => Promise.resolve(`user-${k}`));
    const [data] = createResource(id, fetcher);
    await tick();
    expect(data.latest).toBe('user-1');
    setId(2);
    await tick();
    expect(data.latest).toBe('user-2');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe('resource port: a load in flight', () => {
  const slow = <T>(value: T) => new Promise<T>((r) => setTimeout(() => r(value), 20));

  it('survives its source running again with the same key', async () => {
    const [path, setPath] = createSignal('/products');
    const aborted = vi.fn();
    const fetcher = vi.fn(() => {
      onCleanup(aborted);
      return slow('list');
    });
    const [data] = createResource(() => path().startsWith('/products'), fetcher);
    await tick();
    setPath('/products/1');
    await tick(40);
    expect(data.state).toBe('ready');
    expect(data.latest).toBe('list');
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(aborted).not.toHaveBeenCalled();
  });

  it('survives a change of a signal its fetcher read', async () => {
    const [user, setUser] = createSignal({ id: 'a' });
    const fetcher = vi.fn(() => slow(user().id));
    const [data] = createResource(fetcher);
    await tick();
    setUser({ id: 'a' });
    await tick(40);
    expect(data.state).toBe('ready');
    expect(data.latest).toBe('a');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('is replaced when the key changes, and dropped when the source turns off', async () => {
    const [id, setId] = createSignal<string | null>('a');
    const [data] = createResource(id, (k: string) => (k === 'a' ? slow(k) : Promise.resolve(k)));
    await tick();
    setId('b');
    await tick(40);
    expect(data.latest).toBe('b');
    setId('a');
    await tick();
    setId(null);
    await tick(40);
    expect(data.state).toBe('unresolved');
    expect(data.latest).toBe('b');
    setId('b');
    await tick();
    expect(data.state).toBe('ready');
  });

  it('is replaced by a refetch', async () => {
    let n = 0;
    const [data, { refetch }] = createResource(() => (++n === 1 ? slow('first') : Promise.resolve('second')));
    await tick();
    refetch();
    await tick(40);
    expect(data.latest).toBe('second');
  });

  it('waits for a source that reads another resource', async () => {
    const [user, { mutate }] = createResource(() => slow({ id: 1 }));
    const fetcher = vi.fn((id: number) => slow(`orders-${id}`));
    const [orders] = createResource(() => user.latest?.id, fetcher);
    await tick(60);
    expect(orders.latest).toBe('orders-1');
    mutate({ id: 1 });
    await tick(40);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe('resource port. SSR seeding (reuses the legacy __FX_DATA__ hooks)', () => {
  it('seeds from server data and does not fetch on the first run', async () => {
    let rid = 0;
    setResourceIdSource(() => `r${rid++}`);
    setServerDataGetter((id) => (id === 'r0' ? { value: 'from-server' } : undefined));

    const fetcher = vi.fn(() => Promise.resolve('from-client'));
    const [data] = createResource(fetcher);

    // seeded synchronously: ready, server value, no fetch
    expect(data.state).toBe('ready');
    expect(data.latest).toBe('from-server');
    await tick();
    expect(fetcher).not.toHaveBeenCalled();
  });
});

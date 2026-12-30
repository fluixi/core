/**
 * A server render in parts: the shell with each waiting boundary's fallback between markers,
 * then each boundary's content as it resolves, with its own data.
 */
import { describe, expect, it } from 'vitest';
import { createComponent, createNativeElement, waitForServer } from '@fluixi/dom';
import { renderToStreamParts, type StreamPart } from '@fluixi/dom/server';
import { createResource } from '@fluixi/reactive/signal';
// Keeps the request across awaits, as a server does.
import '@fluixi/server';
import { Suspense } from './suspense.js';

const later = <T,>(value: T, ms: number) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

/** A component whose text arrives after `ms`. */
const Slow = (text: string, ms: number, options: { critical?: boolean } = {}) => () => {
  const [value] = createResource(() => later(text, ms), options);
  return () => value();
};

const render = async (app: () => unknown, timeout?: number) => {
  const parts: StreamPart[] = [];
  const started = Date.now();
  const times: number[] = [];
  await renderToStreamParts(
    app,
    (part) => {
      parts.push(part);
      times.push(Date.now() - started);
    },
    { hydrationKeys: false, ...(timeout ? { timeout } : {}) },
  );
  return { parts, times };
};

describe('renderToStreamParts', () => {
  it('sends a boundary once a guest rendered in it has written its markup', async () => {
    // Like a Vue or React component in the boundary: its server render settles after the data.
    const WithGuest = () => {
      const [value] = createResource(() => later('data', 20));
      return () => {
        if (!value()) return undefined;
        const host = createNativeElement('div') as unknown as { innerHTML: string };
        waitForServer(later(null, 20).then(() => (host.innerHTML = 'guest markup')));
        return host;
      };
    };
    const { parts } = await render(() => createComponent(Suspense, { fallback: 'wait', children: createComponent(WithGuest, {}) }));
    expect(parts.map((p) => p.kind)).toEqual(['shell', 'boundary']);
    expect(parts[1]!.html).toBe('<div>guest markup</div>');
  });

  it('sends the shell before a slow boundary, then the boundary with its data', async () => {
    const { parts, times } = await render(() => ['top ', createComponent(Suspense, { fallback: 'wait', children: createComponent(Slow('late', 60), {}) })]);
    expect(parts.map((p) => p.kind)).toEqual(['shell', 'boundary']);
    const [shell, part] = parts;
    expect(shell!.html).toMatch(/^top <!--fx-b:([0-9a-z]+)-->wait<!--\/fx-b:\1-->$/);
    expect(times[0]).toBeLessThan(50);
    expect(part!.id).toBe(/fx-b:([0-9a-z]+)/.exec(shell!.html)![1]);
    expect(part!.html).toBe('late');
    expect(part!.data).toContain('data-fx-data');
    expect(part!.data).toContain('"late"');
    expect(shell!.data).not.toContain('"late"');
  });

  it('holds the shell for critical work, even under a boundary, and sends it whole', async () => {
    const { parts } = await render(() => createComponent(Suspense, { fallback: 'wait', children: createComponent(Slow('route data', 30, { critical: true }), {}) }));
    expect(parts.map((p) => p.kind)).toEqual(['shell']);
    expect(parts[0]!.html).toBe('route data');
    expect(parts[0]!.data).toContain('__FX_DATA__');
  });

  it('sends a boundary resolved before the shell inside it, without markers', async () => {
    const { parts } = await render(() => createComponent(Suspense, { fallback: 'wait', children: 'ready' }));
    expect(parts).toHaveLength(1);
    expect(parts[0]!.html).toBe('ready');
  });

  it('streams a nested boundary after its outer one, each in its own part', async () => {
    const Inner = () => createComponent(Suspense, { fallback: 'inner wait', children: createComponent(Slow('inner', 80), {}) });
    const Outer = () => [createComponent(Slow('outer ', 30), {}), createComponent(Inner, {})];
    const { parts } = await render(() => createComponent(Suspense, { fallback: 'outer wait', children: createComponent(Outer, {}) }));
    expect(parts.map((p) => p.kind)).toEqual(['shell', 'boundary', 'boundary']);
    expect(parts[1]!.html).toMatch(/^outer <!--fx-b:([0-9a-z]+)-->inner wait<!--\/fx-b:\1-->$/);
    expect(parts[2]!.html).toBe('inner');
  });

  it('leaves a boundary that misses the timeout on its fallback', async () => {
    const { parts } = await render(() => createComponent(Suspense, { fallback: 'wait', children: createComponent(Slow('never in time', 300), {}) }), 50);
    expect(parts.map((p) => p.kind)).toEqual(['shell']);
    expect(parts[0]!.html).toContain('wait');
  });
});

describe('a shell node that changes after it went out', () => {
  it('is reported in development', async () => {
    const { createSignal } = await import('@fluixi/reactive/signal');
    const { vi } = await import('vitest');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const [label, setLabel] = createSignal('before');
    const Writes = () => {
      const [value] = createResource(() => later('late', 30).then((v) => (setLabel('after'), v)));
      return () => value();
    };
    await render(() => [() => label(), createComponent(Suspense, { fallback: 'wait', children: createComponent(Writes, {}) })]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('markup the shell sent changed after it went out'));
    warn.mockRestore();
  });

  it('is not reported when the shell stays as sent', async () => {
    const { vi } = await import('vitest');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(() => ['top ', createComponent(Suspense, { fallback: 'wait', children: createComponent(Slow('late', 30), {}) })]);
    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('markup the shell sent changed'));
    warn.mockRestore();
  });
});

describe('a cold lazy route under a boundary', () => {
  it('streams the slow boundary inside it, as on a warm request', async () => {
    const { lazy } = await import('./lazy.js');
    const Page = () => ['page ', createComponent(Suspense, { fallback: 'wait', children: createComponent(Slow('late', 80), {}) })];
    const Route = lazy(() => new Promise<{ default: typeof Page }>((resolve) => setTimeout(() => resolve({ default: Page }), 20)), { critical: true });
    const { parts } = await render(() => createComponent(Suspense, { fallback: 'route', children: createComponent(Route, {}) }));
    expect(parts.map((p) => p.kind)).toEqual(['shell', 'boundary']);
    expect(parts[0]!.html).toMatch(/^page <!--fx-b:/);
  });
});

describe('a cold lazy route asked for by several requests at once', () => {
  const cold = async () => {
    const { lazy } = await import('./lazy.js');
    const Page = (props: { name: string }) => `page ${props.name}`;
    return lazy(() => later({ default: Page }, 30), { critical: true });
  };

  it('holds the shell of each request for the module', async () => {
    const Route = await cold();
    const visit = (name: string) => render(() => createComponent(Suspense, { fallback: 'route', get children() { return createComponent(Route, { name }); } }));
    const visits = await Promise.all([visit('a'), later(null, 10).then(() => visit('b')), visit('c')]);
    expect(visits.map(({ parts }) => parts.map((p) => [p.kind, p.html]))).toEqual([[['shell', 'page a']], [['shell', 'page b']], [['shell', 'page c']]]);
  });

  it('renders it in each request without a boundary either', async () => {
    const Route = await cold();
    const visits = await Promise.all(['a', 'b'].map((name) => render(() => createComponent(Route, { name }))));
    expect(visits.map(({ parts }) => parts[0]!.html)).toEqual(['page a', 'page b']);
  });
});

describe('a boundary whose read waits on a cold lazy child', () => {
  it('still streams: its data belongs to the boundary it was created under', async () => {
    const { lazy } = await import('./lazy.js');
    const Child = (props: { text: () => string | undefined }) => () => props.text();
    const LazyChild = lazy(() => new Promise<{ default: typeof Child }>((resolve) => setTimeout(() => resolve({ default: Child }), 10)));
    const Holder = () => {
      const [value] = createResource(() => later('late', 120));
      return createComponent(LazyChild, { text: () => value() });
    };
    const { parts, times } = await render(() => ['top ', createComponent(Suspense, { fallback: 'wait', get children() { return createComponent(Holder, {}); } })]);
    expect(parts.map((p) => p.kind)).toEqual(['shell', 'boundary']);
    expect(times[0]).toBeLessThan(80);
    expect(parts[1]!.html).toBe('late');
  });
});

describe('a streamed boundary whose data fails', () => {
  it('is left to the browser when an error boundary around it catches the error and its content renders empty', async () => {
    const { vi } = await import('vitest');
    const { ErrorBoundary } = await import('@fluixi/dom');
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken = () => {
      const [value] = createResource(() => later(null, 30).then(() => Promise.reject(new Error('gone'))));
      return createComponent(() => () => (value() as { title?: string } | undefined)?.title, {});
    };
    const { parts } = await render(() =>
      createComponent(ErrorBoundary, { fallback: 'failed', get children() { return createComponent(Suspense, { fallback: 'wait', get children() { return createComponent(Broken, {}); } }); } }),
    );
    // No part: an empty one would replace the fallback with nothing until the browser renders it.
    expect(parts.map((p) => p.kind)).toEqual(['shell']);
    expect(parts[0]!.html).toContain('wait');
    logged.mockRestore();
  });

  it('is left to the browser, the response completes, and nothing goes unhandled', async () => {
    const { vi } = await import('vitest');
    const { ErrorBoundary } = await import('@fluixi/dom');
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);
    const Broken = () => {
      const [value] = createResource(() => later(null, 30).then(() => Promise.reject(new Error('gone'))));
      return () => value();
    };
    const Fine = Slow('fine', 60);
    const { parts } = await render(() => [
      createComponent(ErrorBoundary, { fallback: 'failed', get children() { return createComponent(Suspense, { fallback: 'wait', get children() { return createComponent(Broken, {}); } }); } }),
      createComponent(Suspense, { fallback: 'later', get children() { return createComponent(Fine, {}); } }),
    ]);
    await later(null, 20);
    process.off('unhandledRejection', onUnhandled);
    // The failed boundary keeps its markers and fallback for the browser; the other one streams.
    expect(parts.map((p) => p.kind)).toEqual(['shell', 'boundary']);
    expect(parts[0]!.html).toMatch(/<!--fx-b:([0-9a-z]+)-->wait<!--\/fx-b:\1-->/);
    expect(parts[1]!.html).toBe('fine');
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('failed to render'), expect.any(Error));
    expect(unhandled).toEqual([]);
    logged.mockRestore();
  });
});

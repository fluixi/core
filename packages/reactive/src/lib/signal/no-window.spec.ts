// @vitest-environment node
/** A page with a `document` and no `window`, as NativeScript has: still one user, not a server. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { currentResourceCache } from './graph/ssr-hooks.js';
import { defaultRetry } from './retry.js';
import { onRefresh } from './refresh.js';
import { onUnread, retain } from './collect.js';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a document without a window', () => {
  it('keeps one cache for the page', () => {
    vi.stubGlobal('document', {});
    expect(currentResourceCache()).toBe(currentResourceCache());
  });

  it('retries as a browser does', () => {
    vi.stubGlobal('document', {});
    expect(defaultRetry()).toBe(2);
  });

  it('reports a key its last reader left', async () => {
    vi.stubGlobal('document', {});
    const left: string[] = [];
    const cache = currentResourceCache();
    onUnread(cache, (key) => left.push(key));
    retain(cache, 'a', 1000)();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(left).toEqual(['a']);
  });

  it('takes a window that has no events', () => {
    vi.stubGlobal('document', {});
    vi.stubGlobal('window', {});
    expect(() => onRefresh(['focus'], () => {})()).not.toThrow();
  });
});

describe('a server', () => {
  it('shares no cache and does not retry, even with a window defined', () => {
    vi.stubGlobal('window', {});
    expect(currentResourceCache()).not.toBe(currentResourceCache());
    expect(defaultRetry()).toBe(0);
  });
});

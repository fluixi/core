// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createHead, mountHead, runWithHead } from '@fluixi/head';
import { createTheme } from './index.js';
import { setStylesheetUrls } from './stylesheets.js';

const clearCookies = () => {
  for (const part of document.cookie.split(';')) {
    const name = part.split('=')[0]!.trim();
    if (name) document.cookie = `${name}=; Max-Age=0; Path=/`;
  }
};
const envelope = (value: string) => encodeURIComponent(JSON.stringify({ v: 1, value, createdAt: 1 }));

beforeEach(() => {
  clearCookies();
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('data-mode');
});

describe('createTheme', () => {
  it('defaults when nothing stored, applies the attribute on set, and persists', () => {
    const theme = createTheme({ themes: ['light', 'dark'] as const, default: 'light' });
    expect(theme.value()).toBe('light');
    theme.set('dark');
    expect(theme.value()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.cookie).toContain(`theme=${envelope('dark').slice(0, 20)}`);
  });

  it('reads the stored theme over the default at creation, ignoring values not in the list', () => {
    document.cookie = `mode=${envelope('dark')}; Path=/`;
    const theme = createTheme({
      themes: ['light', 'dark'] as const,
      default: 'light',
      storageKey: 'mode',
    });
    expect(theme.value()).toBe('dark');
    document.cookie = `mode=${envelope('neon')}; Path=/`;
    expect(createTheme({ themes: ['light', 'dark'] as const, default: 'light', storageKey: 'mode' }).value()).toBe('light');
  });

  it('keeps the choice in memory with storage: null', () => {
    const theme = createTheme({ themes: ['light', 'dark'] as const, default: 'light', storage: null });
    theme.set('dark');
    expect(theme.value()).toBe('dark');
    expect(document.cookie).not.toContain('theme=');
  });

  it('toggle cycles through the themes list', () => {
    const theme = createTheme({ themes: ['a', 'b', 'c'] as const, default: 'a' });
    theme.toggle();
    expect(theme.value()).toBe('b');
    theme.toggle();
    expect(theme.value()).toBe('c');
    theme.toggle();
    expect(theme.value()).toBe('a'); // wraps
  });

  it('runs hooks and drives isLoading around an async load', async () => {
    const onChange = vi.fn();
    let resolve!: () => void;
    const theme = createTheme({
      themes: ['light', 'dark'] as const,
      default: 'light',
      onChange,
      load: () => new Promise<void>((r) => (resolve = r)),
    });
    theme.set('dark');
    expect(theme.isLoading()).toBe(true);
    // Applied, and so announced, once what the theme needs has arrived.
    expect(onChange).not.toHaveBeenCalled();
    resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(theme.isLoading()).toBe(false);
    expect(onChange).toHaveBeenCalledWith('dark', 'light');
  });

  it('keeps the attribute on the shown theme until an async load finishes', async () => {
    const loads = new Map<string, () => void>();
    const theme = createTheme({
      themes: ['soft', 'glass', 'paper'] as const,
      default: 'soft',
      storage: null,
      attribute: 'data-ui',
      load: (name) => new Promise<void>((r) => loads.set(name, r)),
    });
    const attribute = () => document.documentElement.getAttribute('data-ui');
    document.documentElement.setAttribute('data-ui', 'soft');

    theme.set('glass');
    expect(theme.value()).toBe('glass');
    expect(attribute()).toBe('soft');
    loads.get('glass')!();
    await new Promise((r) => setTimeout(r, 0));
    expect(attribute()).toBe('glass');

    // The newest choice wins: paper's load finishing first, then an older glass one, leaves paper.
    theme.set('soft');
    theme.set('paper');
    loads.get('paper')!();
    await new Promise((r) => setTimeout(r, 0));
    loads.get('soft')!();
    await new Promise((r) => setTimeout(r, 0));
    expect(attribute()).toBe('paper');
    document.documentElement.removeAttribute('data-ui');
  });

  it('keeps the head on the shown theme too, so it does not switch the page ahead of the load', async () => {
    const head = createHead();
    const unmount = mountHead(head);
    let finish!: () => void;
    const theme = runWithHead(head, () =>
      createTheme({
        themes: ['soft', 'glass'] as const,
        default: 'soft',
        storage: null,
        attribute: 'data-skin',
        script: false,
        load: (name) => (name === 'glass' ? new Promise<void>((r) => (finish = r)) : undefined),
      }),
    );
    const attribute = () => document.documentElement.getAttribute('data-skin');
    await new Promise((r) => setTimeout(r, 0));
    expect(attribute()).toBe('soft');

    theme.set('glass');
    await new Promise((r) => setTimeout(r, 0));
    expect(attribute()).toBe('soft');
    finish();
    await new Promise((r) => setTimeout(r, 0));
    expect(attribute()).toBe('glass');
    unmount();
    document.documentElement.removeAttribute('data-skin');
  });

  it('applies at once when load is synchronous, and after a failed load too', async () => {
    const theme = createTheme({ themes: ['a', 'b'] as const, default: 'a', storage: null, attribute: 'data-x', load: () => undefined });
    theme.set('b');
    expect(document.documentElement.getAttribute('data-x')).toBe('b');

    const failing = createTheme({ themes: ['a', 'b'] as const, default: 'a', storage: null, attribute: 'data-y', load: () => Promise.reject(new Error('offline')) });
    failing.set('b');
    await new Promise((r) => setTimeout(r, 0));
    expect(document.documentElement.getAttribute('data-y')).toBe('b');
    document.documentElement.removeAttribute('data-x');
    document.documentElement.removeAttribute('data-y');
  });

  it('init runs load for a stored choice, not only on set', () => {
    document.cookie = `skin=${envelope('glass')}; Path=/`;
    const load = vi.fn();
    const theme = createTheme({ themes: ['plain', 'glass'] as const, default: 'plain', storageKey: 'skin', attribute: 'data-ui', load });
    theme.init();
    expect(document.documentElement.getAttribute('data-ui')).toBe('glass');
    expect(load).toHaveBeenCalledWith('glass');
    document.documentElement.removeAttribute('data-ui');
  });

  it('headScript embeds the storage key + attribute and sets the attribute', () => {
    const theme = createTheme({
      themes: ['light', 'dark'] as const,
      default: 'light',
      storageKey: 'mode',
      attribute: 'data-mode',
      system: true,
    });
    const s = theme.headScript();
    expect(s).toContain('<script>');
    expect(s).toContain('mode');
    expect(s).toContain('data-mode');
    expect(s).toContain('prefers-color-scheme: dark');
  });

  it('headScript applies the stored cookie before anything loads', () => {
    document.cookie = `mode=${envelope('dark')}; Path=/`;
    const s = createTheme({ themes: ['light', 'dark'] as const, default: 'light', storageKey: 'mode', attribute: 'data-mode' }).headScript();
    document.documentElement.removeAttribute('data-mode');
    new Function(s.replace(/^<script>|<\/script>$/g, ''))();
    expect(document.documentElement.getAttribute('data-mode')).toBe('dark');
  });

  describe('the stored theme\'s stylesheet before paint', () => {
    const links = () => [...document.head.querySelectorAll('link[rel="stylesheet"]')].map((l) => [l.getAttribute('href'), l.getAttribute('blocking')]);
    const run = (script: string) => new Function(script.replace(/^<script>|<\/script>$/g, ''))();
    const skins = () =>
      createTheme({
        themes: ['soft', 'glass'] as const,
        default: 'soft',
        storageKey: 'skin',
        attribute: 'data-ui',
        stylesheet: (skin) => `@ui/skin-${skin}/styles.css`,
      });
    beforeEach(() => {
      document.head.querySelectorAll('link').forEach((l) => l.remove());
      document.cookie = `skin=${envelope('glass')}; Path=/`;
    });
    afterEach(() => {
      setStylesheetUrls(null);
      document.documentElement.removeAttribute('data-ui');
    });

    it('links it, render-blocking, where the server can say where it is', () => {
      setStylesheetUrls((specifier) => (specifier === '@ui/skin-glass/styles.css' ? ['/assets/glass-1.css'] : []));
      run(skins().headScript());
      expect(links()).toEqual([['/assets/glass-1.css', 'render']]);
      expect(document.documentElement.getAttribute('data-ui')).toBe('glass');
    });

    it('writes it as the parser\'s own link while the page still parses, so every browser waits', () => {
      setStylesheetUrls(() => ['/assets/glass-1.css?v="x"&y']);
      const state = vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading');
      const write = vi.spyOn(document, 'write').mockImplementation(() => {});
      run(skins().headScript());
      expect(write).toHaveBeenCalledWith('<link rel="stylesheet" href="/assets/glass-1.css?v=&quot;x&quot;&amp;y">');
      expect(links()).toEqual([]);
      state.mockRestore();
      write.mockRestore();
    });

    it('adds nothing the page links already, as after a server render', () => {
      setStylesheetUrls(() => ['/assets/glass-1.css']);
      const existing = document.createElement('link');
      existing.rel = 'stylesheet';
      existing.href = '/assets/glass-1.css';
      document.head.append(existing);
      run(skins().headScript());
      expect(links()).toEqual([['/assets/glass-1.css', null]]);
    });

    it('links nothing when nothing says where stylesheets are', () => {
      run(skins().headScript());
      expect(links()).toEqual([]);
      expect(document.documentElement.getAttribute('data-ui')).toBe('glass');
    });
  });
});

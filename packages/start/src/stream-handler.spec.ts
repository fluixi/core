/**
 * A page streamed in parts through start: the request is marked when `stream` is on, the mount
 * element closes where the shell ends, a part's modules become links held for its boundary, and a
 * cookie set after the shell is reported.
 */
import { describe, expect, it, vi } from 'vitest';
import { appendResponseHeader, getRequestLocals } from '@fluixi/dom';
import { SHELL_END, streamedRequest } from '@fluixi/dom/server';
import { createHandlerFrom } from './handler-core.js';

const TEMPLATE = '<!doctype html><html><head><title>t</title></head><body><div id="root"></div><p>after</p></body></html>';
const enc = new TextEncoder();
const body = (pieces: string[], each?: (i: number) => void) =>
  new ReadableStream<Uint8Array>({
    async start(controller) {
      for (let i = 0; i < pieces.length; i++) {
        each?.(i);
        controller.enqueue(enc.encode(pieces[i]!));
        await new Promise((r) => setTimeout(r, 1));
      }
      controller.close();
    },
  });
const part = '<!--fx-bm:1:' + encodeURIComponent(JSON.stringify(['src/late.tsx'])) + '--><div hidden id="fx-b:1">late</div><script>$fx.s("1")</script>';

describe('a streamed page through start', () => {
  it('marks the request, closes the mount after the shell, and links a part\'s modules for its boundary', async () => {
    let seen: unknown;
    const request = new Request('http://app.test/');
    getRequestLocals(request).nonce = 'n0nce';
    const mod = {
      renderStream: () => {
        seen = streamedRequest(request);
        return body([`<p>shell</p><!--fx-b:1-->wait<!--/fx-b:1-->${SHELL_END}`, part]);
      },
    };
    const handler = createHandlerFrom({ template: TEMPLATE, mod, cfg: { ssr: true, mountId: 'root', stream: { timeout: 3000 } }, moduleAssets: { 'src/late.tsx': ['/assets/late-1.css'] } });
    const html = await (await handler(request)).text();
    expect(seen).toEqual({ timeout: 3000, nonce: 'n0nce' });
    expect(html).toMatch(/<div id="root" data-fluixi="[^"]*"><p>shell<\/p><!--fx-b:1-->wait<!--\/fx-b:1--><\/div><link rel="stylesheet" href="\/assets\/late-1.css" data-fx-b="1"><script type="application\/json" data-fx-modules>\[[^\]]*\]<\/script><div hidden id="fx-b:1">late<\/div>/);
    expect(html).not.toContain('fx-shell-end');
    expect(html.endsWith('<p>after</p></body></html>')).toBe(true);
    expect(html.match(/<\/div>/g)!.length).toBe(2);
  });

  it('does not mark the request when stream is off', async () => {
    let seen: unknown = 'unset';
    const request = new Request('http://app.test/');
    const mod = { renderStream: () => ((seen = streamedRequest(request)), body(['<p>whole</p>'])) };
    await (await createHandlerFrom({ template: TEMPLATE, mod, cfg: { ssr: true, mountId: 'root' } })(request)).text();
    expect(seen).toBeUndefined();
  });

  it('reports a cookie set after the shell went out', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const request = new Request('http://app.test/');
    const mod = {
      renderStream: () => body([`<p>shell</p>${SHELL_END}`, part], (i) => i === 1 && appendResponseHeader('set-cookie', 'session=late', request)),
    };
    const response = await createHandlerFrom({ template: TEMPLATE, mod, cfg: { ssr: true, mountId: 'root', stream: true } })(request);
    await response.text();
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('set-cookie set after the response\'s headers went out was dropped'));
    warn.mockRestore();
  });
});

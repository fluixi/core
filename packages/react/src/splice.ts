import { SLOT_ATTRIBUTE } from '@fluixi/core/interop';

export { SLOT_ATTRIBUTE };
export const OPEN_ATTRIBUTE = 'data-fx-open';
export const CLOSE_ATTRIBUTE = 'data-fx-close';

const OPEN = `<template ${OPEN_ATTRIBUTE}="`;
const CLOSE = `<template ${CLOSE_ATTRIBUTE}="`;
const END = '"></template>';

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'", '&#39;': "'" };
const unescape = (value: string) => value.replace(/&(?:amp|lt|gt|quot|#x27|#39);/g, (entity) => ENTITIES[entity]);

/** How many characters at the end of `text` could begin a marker that the next chunk completes. */
function partialMarker(text: string): number {
  for (let keep = Math.min(text.length, Math.max(OPEN.length, CLOSE.length) - 1); keep > 0; keep--) {
    const tail = text.slice(text.length - keep);
    if (OPEN.startsWith(tail) || CLOSE.startsWith(tail)) return keep;
  }
  return 0;
}

export interface ServerHtmlSplicer {
  /** Takes the next chunk of the server render and returns what can be sent so far. */
  write(chunk: string): string;
  /** Returns what is left once the render has ended. */
  end(): string;
}

/** Splices server HTML that arrives in chunks, such as from `renderToPipeableStream`. */
export function createServerHtmlSplicer(): ServerHtmlSplicer {
  let pending = '';
  function take(final: boolean): string {
    let out = '';
    for (;;) {
      const open = pending.indexOf(OPEN);
      const close = pending.indexOf(CLOSE);
      const at = open < 0 ? close : close < 0 ? open : Math.min(open, close);
      if (at < 0) {
        const keep = final ? 0 : partialMarker(pending);
        out += pending.slice(0, pending.length - keep);
        pending = pending.slice(pending.length - keep);
        return out;
      }
      out += pending.slice(0, at);
      pending = pending.slice(at);
      const start = at === open ? OPEN.length : CLOSE.length;
      const end = pending.indexOf(END, start);
      if (end < 0) {
        if (!final) return out;
        out += pending;
        pending = '';
        return out;
      }
      out += unescape(pending.slice(start, end));
      pending = pending.slice(end + END.length);
    }
  }
  return {
    write: (chunk) => {
      pending += chunk;
      return take(false);
    },
    end: () => take(true),
  };
}

/**
 * Writes the Fluixi markup of `toReact` components with React children back into a server
 * render. React renders those children with its own context but sends only balanced elements,
 * so the Fluixi markup before and after them travels in marker templates; this puts it back as
 * HTML. Call it on the result of `renderToString`, or use `createServerHtmlSplicer` or
 * `serverHtmlSpliceStream` on a stream.
 */
export function spliceServerHtml(html: string): string {
  const splicer = createServerHtmlSplicer();
  return splicer.write(html) + splicer.end();
}

/** `spliceServerHtml` for a web stream of HTML, such as React's `renderToReadableStream`. */
export function serverHtmlSpliceStream(): TransformStream<Uint8Array | string, Uint8Array> {
  const splicer = createServerHtmlSplicer();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  return new TransformStream({
    transform(chunk, controller) {
      const text = splicer.write(typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true }));
      if (text) controller.enqueue(encoder.encode(text));
    },
    flush(controller) {
      const text = splicer.write(decoder.decode()) + splicer.end();
      if (text) controller.enqueue(encoder.encode(text));
    },
  });
}

/** Splits the Fluixi markup around the slot element where the component placed its children. */
export function splitAtSlot(html: string): { before: string; after: string } | undefined {
  const open = new RegExp(`<fluixi-boundary[^>]*\\s${SLOT_ATTRIBUTE}(?:=""|\\b)[^>]*>`).exec(html);
  if (!open) return undefined;
  const at = open.index + open[0].length;
  const close = '</fluixi-boundary>';
  if (!html.startsWith(close, at)) return undefined;
  return { before: html.slice(0, at), after: html.slice(at) };
}

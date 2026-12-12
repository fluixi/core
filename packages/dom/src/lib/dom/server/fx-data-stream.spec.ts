// @vitest-environment jsdom
/**
 * A streamed page carries the shell's data block and one block per part: the client reads them
 * as one, in document order, and skips a block that does not parse.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  document.body.innerHTML = '';
  vi.resetModules();
});

describe('getServerData on a streamed page', () => {
  it('merges the parts\' blocks after the shell\'s, and skips one that does not parse', async () => {
    document.body.innerHTML =
      '<div id="root"><script type="application/json" id="__FX_DATA__">{"r0":"shell","r1":"old"}</script></div>' +
      '<script type="application/json" data-fx-data>{"r1":"part","r2":"late"}</script>' +
      '<script type="application/json" data-fx-data>{broken</script>' +
      '<script type="application/json" data-fx-data>{"r3":"last"}</script>';
    const { getServerData } = await import('./fx-data.js');
    expect(getServerData()).toEqual({ r0: 'shell', r1: 'part', r2: 'late', r3: 'last' });
  });
});

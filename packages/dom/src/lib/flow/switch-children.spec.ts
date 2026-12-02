/**
 * A branch's content that changes on its own (a memo, what a deferred component returns until
 * its code arrives) is handed on as it is: Switch read it, so a change rebuilt the branch, and
 * a `load:` component inside a Match lost its server content and never rendered.
 */
import { describe, expect, it } from 'vitest';
import { createMemo, createRoot, createSignal } from '@fluixi/reactive/signal';
import { Match, Switch } from './switch.js';

describe('Switch children', () => {
  it('hands a memo on without rebuilding the branch when it changes', () => {
    createRoot((dispose) => {
      const [ready, setReady] = createSignal(false);
      let built = 0;
      const branch = () => {
        built += 1;
        return createMemo(() => (ready() ? 'loaded' : 'waiting'));
      };
      const view = Switch({
        children: [Match({ when: () => true, get children() { return branch(); } })],
      }) as () => unknown;
      const content = view() as () => string;
      expect(content()).toBe('waiting');
      setReady(true);
      expect(view()).toBe(content);
      expect(content()).toBe('loaded');
      expect(built).toBe(1);
      dispose();
    });
  });

  it('still renders a callback with the matched value, built once per match', () => {
    createRoot((dispose) => {
      const [id, setId] = createSignal('a');
      const [other, setOther] = createSignal(0);
      let built = 0;
      const view = Switch({
        children: [Match({ when: () => id(), children: (v: unknown) => (built++, other(), `id ${String(v)}`) })],
      }) as () => unknown;
      expect(view()).toBe('id a');
      setOther(1);
      expect(view()).toBe('id a');
      expect(built).toBe(1);
      setId('b');
      expect(view()).toBe('id b');
      dispose();
    });
  });
});

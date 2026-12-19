/**
 * A form posted before JavaScript ran: where it posts, how the server finds the action, and the
 * submission the browser starts from after the server rendered it.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { createRoot } from '@fluixi/reactive/signal';
import { action, useSubmission } from './data.js';

const registry = () =>
  (globalThis as Record<symbol, unknown>)[Symbol.for('fluixi.actions')] as Map<string, { fn: unknown }>;

afterEach(() => {
  delete (globalThis as { __FX_DATA__?: unknown }).__FX_DATA__;
});

describe('an action posted without JavaScript', () => {
  it('posts to the page itself, with its name', () => {
    const book = action(async (fields: { guest: string }) => fields.guest, 'room.book');
    expect(book.url).toBe('?_action=room.book');
  });

  it('carries the arguments bound with `with`', () => {
    const remove = action(async (id: number, _fields: unknown) => id, 'item.remove');
    expect(remove.with!(42).url).toBe('?_action=item.remove&_args=42');
    expect(remove.with!({ id: 'a&b' }).url).toBe(`?_action=item.remove&_args=${encodeURIComponent('{"id":"a&b"}')}`);
  });

  it('registers the action under its name, and a bound copy does not replace it', () => {
    const fn = async (id: number) => id;
    const remove = action(fn, 'list.remove');
    remove.with!(1);
    expect(registry().get('list.remove')!.fn).toBe(fn);
  });

  it('starts the browser from the submission the server rendered', () => {
    const book = action(async (fields: { guest: string }) => ({ guest: fields.guest }), 'posted.book');
    (globalThis as { __FX_DATA__?: unknown }).__FX_DATA__ = {
      __fx_action: { name: 'posted.book', input: { guest: 'Awa' }, result: { guest: 'Awa' } },
    };
    createRoot(() => {
      const submission = useSubmission(book)();
      expect(submission?.pending).toBe(false);
      expect(submission?.input).toEqual({ guest: 'Awa' });
      expect(submission?.result).toEqual({ guest: 'Awa' });
    });
  });

  it('gives a failed one its error, with the refusal status', () => {
    const book = action(async () => null, 'posted.fail');
    (globalThis as { __FX_DATA__?: unknown }).__FX_DATA__ = {
      __fx_action: { name: 'posted.fail', input: {}, error: { message: 'Full', status: 409, code: 'full' } },
    };
    createRoot(() => {
      const error = useSubmission(book)()?.error;
      expect(error).toBeInstanceOf(Error);
      expect(error.message).toBe('Full');
      expect(error.status).toBe(409);
    });
  });

  it("leaves another action's submission alone", () => {
    const other = action(async () => null, 'posted.other');
    (globalThis as { __FX_DATA__?: unknown }).__FX_DATA__ = {
      __fx_action: { name: 'posted.book2', input: {}, result: 1 },
    };
    createRoot(() => expect(useSubmission(other)()).toBeUndefined());
  });
});

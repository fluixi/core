import { afterEach, describe, expect, it, vi } from 'vitest';
import { getRequestLocals } from '@fluixi/server';
import { answerFormAction, isFormAction } from './form-action.js';

const ACTIONS = Symbol.for('fluixi.actions');
const registry = (): Map<string, { fn: (...args: unknown[]) => unknown }> =>
  ((globalThis as Record<symbol, unknown>)[ACTIONS] ??= new Map()) as Map<string, { fn: (...args: unknown[]) => unknown }>;

const post = (path: string, body: Record<string, string>, headers: Record<string, string> = { origin: 'http://app.test' }) =>
  new Request(`http://app.test${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(body).toString(),
  });

/** A page renderer that records what it was asked to render and the submission it saw. */
function pages() {
  const seen: { url: string; method: string; posted: unknown; user: unknown }[] = [];
  const render = async (request: Request) => {
    const locals = getRequestLocals(request);
    seen.push({ url: request.url, method: request.method, posted: locals.__fx_action, user: locals.user });
    return new Response('<p>page</p>', { status: 200, headers: { 'content-type': 'text/html' } });
  };
  return { seen, render };
}

afterEach(() => registry().clear());

describe('isFormAction', () => {
  it('takes a form post naming an action, nothing else', () => {
    expect(isFormAction(post('/rooms/loft?_action=room.book', {}))).toBe(true);
    expect(isFormAction(post('/rooms/loft', {}))).toBe(false);
    expect(isFormAction(new Request('http://app.test/x?_action=a'))).toBe(false);
    const json = new Request('http://app.test/x?_action=a', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    expect(isFormAction(json)).toBe(false);
  });
});

describe('answerFormAction', () => {
  it('runs the action with the fields, then renders the page with its submission', async () => {
    const fn = vi.fn(async (fields: { guest: string }) => ({ booked: fields.guest }));
    registry().set('room.book', { fn: fn as never });
    const { seen, render } = pages();
    const response = await answerFormAction(post('/rooms/loft?view=1&_action=room.book', { guest: 'Awa', nights: '2' }), render);
    expect(fn).toHaveBeenCalledWith({ guest: 'Awa', nights: '2' });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('<p>page</p>');
    expect(seen).toEqual([
      {
        url: 'http://app.test/rooms/loft?view=1',
        method: 'GET',
        posted: { name: 'room.book', input: { guest: 'Awa', nights: '2' }, result: { booked: 'Awa' } },
        user: undefined,
      },
    ]);
  });

  it('refuses a post from another site, and one that says nothing of where it came from', async () => {
    registry().set('room.book', { fn: vi.fn() });
    const { render } = pages();
    expect((await answerFormAction(post('/r?_action=room.book', {}, { origin: 'https://evil.test' }), render)).status).toBe(403);
    expect((await answerFormAction(post('/r?_action=room.book', {}, {}), render)).status).toBe(403);
    expect((await answerFormAction(post('/r?_action=room.book', {}, { 'sec-fetch-site': 'cross-site' }), render)).status).toBe(403);
    expect((await answerFormAction(post('/r?_action=room.book', {}, { 'sec-fetch-site': 'same-origin' }), render)).status).toBe(200);
    expect(registry().get('room.book')!.fn).toHaveBeenCalledTimes(1);
  });

  it('renders the page once first when the action has not loaded yet', async () => {
    const fn = vi.fn(async () => 'ok');
    const { seen, render } = pages();
    const loading = async (request: Request) => {
      registry().set('late.action', { fn });
      return render(request);
    };
    const response = await answerFormAction(post('/late?_action=late.action', { a: '1' }), loading);
    expect(response.status).toBe(200);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(seen.map((s) => s.posted)).toEqual([undefined, { name: 'late.action', input: { a: '1' }, result: 'ok' }]);
  });

  it('answers 404 for an action no page defines', async () => {
    const { render } = pages();
    expect((await answerFormAction(post('/x?_action=nothing', {}), render)).status).toBe(404);
  });

  it('passes the arguments bound with `with` first', async () => {
    const fn = vi.fn(async (id: unknown, fields: unknown) => ({ id, fields }));
    registry().set('item.remove', { fn: fn as never });
    const { render } = pages();
    await answerFormAction(post(`/list?_action=item.remove&_args=${encodeURIComponent('{"id":7}')}`, { note: 'x' }), render);
    expect(fn).toHaveBeenCalledWith({ id: 7 }, { note: 'x' });
    expect((await answerFormAction(post('/list?_action=item.remove&_args=%7Bnot', {}), render)).status).toBe(400);
  });

  it('keeps a refusal its status and code, and a fault its message out of production', async () => {
    registry().set('refuse', { fn: async () => { throw Object.assign(new Error('Room is full'), { status: 409, code: 'full' }); } });
    registry().set('crash', { fn: async () => { throw new Error('db password wrong'); } });
    const { seen, render } = pages();
    const refused = await answerFormAction(post('/r?_action=refuse', {}), render);
    expect(refused.status).toBe(409);
    expect(seen.at(-1)!.posted).toEqual({ name: 'refuse', input: {}, error: { message: 'Room is full', status: 409, code: 'full' } });

    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const crashed = await answerFormAction(post('/r?_action=crash', {}), render, { production: true });
    expect(crashed.status).toBe(500);
    expect(seen.at(-1)!.posted).toEqual({ name: 'crash', input: {}, error: { message: 'Internal Server Error', status: 500 } });
    errors.mockRestore();
    await answerFormAction(post('/r?_action=crash', {}), render);
    expect(seen.at(-1)!.posted).toMatchObject({ error: { message: 'db password wrong' } });
  });

  it('follows a redirect the action throws, only to this site', async () => {
    const redirect = (to: string) => Object.assign(new Error('redirect'), { [Symbol.for('fluixi.routeRedirect')]: true, to, status: 303 });
    registry().set('go.home', { fn: async () => { throw redirect('/rooms'); } });
    registry().set('go.away', { fn: async () => { throw redirect('//evil.test/x'); } });
    const { render } = pages();
    const home = await answerFormAction(post('/r?_action=go.home', {}), render);
    expect(home.status).toBe(303);
    expect(home.headers.get('location')).toBe('/rooms');
    const away = await answerFormAction(post('/r?_action=go.away', {}), render);
    expect(away.headers.get('location')).toBeNull();
    expect(away.status).toBe(500);
  });

  it('carries what middleware put on the request to the page', async () => {
    registry().set('room.book', { fn: async () => 'ok' });
    const { seen, render } = pages();
    const request = post('/r?_action=room.book', {});
    getRequestLocals(request).user = { id: 'u1' };
    await answerFormAction(request, render);
    expect(seen.at(-1)!.user).toEqual({ id: 'u1' });
  });
});

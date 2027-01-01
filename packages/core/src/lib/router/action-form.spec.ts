// @vitest-environment jsdom
/** <ActionForm> posts its fields to a router action, and works as a plain form without script. */
import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@fluixi/dom';
import { createSignal } from '@fluixi/reactive';
import { ensureIntegration } from '../render/component.js';
import * as router from './index.js';
import { ActionForm, Router, createMemoryHistory } from './index.js';
import { action } from './data.js';

beforeEach(() => ensureIntegration());

describe('<ActionForm>', () => {
  it('posts to the action url and hands the fields to the action', async () => {
    const received: Record<string, unknown>[] = [];
    const save = action(async (fields: Record<string, unknown>) => {
      received.push(fields);
    }, 'note.save');
    const container = document.createElement('div');
    document.body.appendChild(container);

    const Page = () => {
      const field = document.createElement('input');
      field.name = 'title';
      field.value = 'Hello';
      return ActionForm({ action: save, children: field } as never);
    };
    render(() => Router({ routes: [{ path: '/', component: Page }], history: createMemoryHistory('/') } as never), container);
    await Promise.resolve();

    const form = container.querySelector('form')!;
    expect(form.getAttribute('method')).toBe('post');
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await Promise.resolve();
    expect(received).toEqual([{ title: 'Hello' }]);
  });

  it('follows its class and attributes', async () => {
    const [busy, setBusy] = createSignal(true);
    const container = document.createElement('div');
    const props = {
      action: action(async () => {}, 'note.attributes'),
      id: 'note',
      get className() { return busy() ? 'busy' : undefined; },
      get 'aria-busy'() { return busy() ? 'true' : undefined; },
      'aria-label': () => (busy() ? 'Saving' : 'Note'),
      get method() { return undefined; },
    };
    render(() => Router({ routes: [{ path: '/', component: () => ActionForm(props as never) }], history: createMemoryHistory('/') } as never), container);
    await Promise.resolve();

    const form = container.querySelector('form')!;
    const seen = () => ['id', 'class', 'aria-busy', 'aria-label', 'method'].map((name) => form.getAttribute(name));
    expect(seen()).toEqual(['note', 'busy', 'true', 'Saving', 'post']);
    setBusy(false);
    await Promise.resolve();
    expect(seen()).toEqual(['note', null, null, 'Note', 'post']);
  });

  it('runs its event handlers, and a submit one that cancels stops the action', async () => {
    const events: string[] = [];
    let cancel = true;
    const save = action(async () => {
      events.push('action');
    }, 'note.handlers');
    const container = document.createElement('div');
    const Page = () =>
      ActionForm({
        action: save,
        onInput: (event: Event) => events.push(event.type),
        onSubmit: (event: Event) => {
          events.push(event.type);
          if (cancel) event.preventDefault();
        },
      } as never);
    render(() => Router({ routes: [{ path: '/', component: Page }], history: createMemoryHistory('/') } as never), container);
    await Promise.resolve();

    const form = container.querySelector('form')!;
    const submit = () => form.dispatchEvent(new Event('submit', { cancelable: true }));
    form.dispatchEvent(new Event('input'));
    submit();
    await Promise.resolve();
    expect(events).toEqual(['input', 'submit']);

    cancel = false;
    submit();
    await Promise.resolve();
    expect(events).toEqual(['input', 'submit', 'submit', 'action']);
  });

  it('is the only form the router exports', () => {
    expect('Form' in router).toBe(false);
  });
});

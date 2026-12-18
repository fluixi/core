// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { createRoot, createSignal, flush } from '@fluixi/reactive/signal';
import { spread } from '@fluixi/dom';

describe('spread onto a read-only property', () => {
  it('sets the attribute for a property with no setter', () => {
    createRoot(() => {
      const button = document.createElement('button');
      spread({ element: button, props: { form: 'details', type: 'submit' } });
      expect(button.getAttribute('form')).toBe('details');
      expect(button.type).toBe('submit');
    });
  });

  it('follows a reactive value and removes the attribute when it goes', () => {
    createRoot(() => {
      const [list, setList] = createSignal<string | undefined>('cities');
      const input = document.createElement('input');
      spread({ element: input, props: { get list() { return list(); } } });
      expect(input.getAttribute('list')).toBe('cities');
      setList('towns');
      flush();
      expect(input.getAttribute('list')).toBe('towns');
      setList(undefined);
      flush();
      expect(input.hasAttribute('list')).toBe(false);
    });
  });

  it('keeps writable properties as properties', () => {
    createRoot(() => {
      const input = document.createElement('input');
      spread({ element: input, props: { value: 'typed', disabled: true } });
      expect(input.value).toBe('typed');
      expect(input.disabled).toBe(true);
    });
  });
});

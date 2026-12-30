// @vitest-environment jsdom
/** Where a prop of a custom element goes by its name: `aria-label` and `android:icon` are attributes. */
import { describe, expect, it } from 'vitest';
import { applyProps, spread } from './props.js';

const setters = {
  spread: (element: Element, props: Record<string, unknown>) => void spread({ element, props, isCustomElement: true, accessors: [] }),
  applyProps,
};

describe.each(Object.entries(setters))('custom element names (%s)', (_name, set) => {
  it('sets a prefixed name as an attribute', () => {
    const element = document.createElement('app-bar');
    set(element, { 'android:systemIcon': 'back' });
    expect(element.getAttribute('android:systemIcon')).toBe('back');
    expect('android:systemIcon' in element).toBe(false);
  });

  it('sets aria and data names as attributes', () => {
    const element = document.createElement('app-bar');
    set(element, { 'aria-label': 'Menu', 'data-id': 3 });
    expect(element.getAttribute('aria-label')).toBe('Menu');
    expect(element.getAttribute('data-id')).toBe('3');
  });

  it('keeps a prefixed name the element has as a property', () => {
    const element = Object.assign(document.createElement('app-bar'), { 'ios:icon': '' });
    set(element, { 'ios:icon': 'back' });
    expect(element['ios:icon']).toBe('back');
  });

  it('keeps every other name as a property', () => {
    const element = document.createElement('app-bar') as HTMLElement & { padding?: unknown };
    set(element, { padding: 24 });
    expect(element.padding).toBe(24);
  });
});

// @vitest-environment jsdom
/**
 * `<Stylesheet>` rendered in the browser after hydration: its fallback shows until the
 * stylesheet's import resolves, which Vite does once the stylesheet applies.
 */
import { describe, expect, it } from 'vitest';
import { createComponent, render } from '@fluixi/dom';
import { Stylesheet } from './stylesheet.js';

describe('<Stylesheet> in the browser', () => {
  it('shows its fallback until the stylesheet has loaded, then its content', async () => {
    let finish!: () => void;
    const root = document.createElement('div');
    render(
      () => createComponent(Stylesheet, { load: () => new Promise<void>((resolve) => (finish = resolve)), fallback: 'loading', children: 'chart' }),
      root,
    );
    await new Promise((r) => setTimeout(r, 0));
    expect(root.textContent).toBe('loading');
    finish();
    await new Promise((r) => setTimeout(r, 0));
    expect(root.textContent).toBe('chart');
  });
});

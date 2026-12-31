// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { createContext, getOwner, onCleanup, useContext } from '@fluixi/core';
import { startClient } from './client/index.js';

/** An app rendered in the browser alone is a component like any other: its setup has an owner. */
it('gives the setup of a client-rendered app an owner', async () => {
  document.body.innerHTML = '<div id="app"></div>';
  const Theme = createContext('light');
  const setup = vi.fn(() => {
    onCleanup(() => {});
    return { owned: getOwner() !== null, theme: useContext(Theme) };
  });
  await startClient(() => { setup(); return document.createTextNode('ready'); });
  expect(document.querySelector('#app')!.textContent).toBe('ready');
  expect(setup).toHaveBeenCalledOnce();
  expect(setup).toHaveReturnedWith({ owned: true, theme: 'light' });
});

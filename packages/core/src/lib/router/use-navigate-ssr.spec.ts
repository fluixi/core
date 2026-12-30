// @vitest-environment jsdom
// router needs a DOM at import time (HTMLElement), so load under jsdom, then turn server
// mode on to exercise the server branch of the router hooks.
import { describe, it, expect } from 'vitest';
import { setServerMode } from '@fluixi/dom';
import { createRoot } from '@fluixi/reactive/signal';
import { useRouter, useNavigate } from './index.js';

function onServer(fn: () => void) {
  setServerMode(true);
  try {
    createRoot(fn);
  } finally {
    setServerMode(false);
  }
}

describe('router hooks: SSR-safe outside <Router>', () => {
  // The storefront crash: a slow data resource settles after the response is
  // serialized + the root disposed, re-running a layout (Navbar) on a detached owner
  // where RouterContext is gone. On the server the hooks must degrade, not throw
  // that re-render's output is discarded anyway.
  it('useRouter returns a safe stub on the server (no throw)', () => {
    onServer(() => {
      const r = useRouter();
      expect(typeof r.location).toBe('function');
      expect(r.location().pathname).toBe('');
      expect(r.params()).toEqual({});
      expect(() => r.router.navigate('/x')).not.toThrow();
    });
  });

  it('useNavigate returns a no-op on the server (no throw)', () => {
    onServer(() => {
      const nav = useNavigate();
      expect(typeof nav).toBe('function');
      expect(() => nav('/anywhere')).not.toThrow();
    });
  });

  it('useRouter throws on the client (genuine misuse outside <Router>)', () => {
    createRoot(() => {
      expect(() => useRouter()).toThrow(/within <Router>/);
    });
  });
});

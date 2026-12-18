import { createElement, Fragment, useSyncExternalStore, type ReactNode } from 'react';

/**
 * Where React guests nested in another React guest's Fluixi children render: portals of the
 * outer tree, so they read its context. Filled before the outer tree mounts, since the nested
 * guests mount first; the outer tree renders what it holds through `Portals`.
 */
export class PortalHost {
  private readonly portals = new Map<string, ReactNode>();
  private snapshot: ReactNode[] = [];
  private readonly listeners = new Set<() => void>();

  set(key: string, portal: ReactNode): void {
    this.portals.set(key, portal);
    this.changed();
  }

  delete(key: string): void {
    if (this.portals.delete(key)) this.changed();
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  readonly read = () => this.snapshot;

  private changed(): void {
    this.snapshot = [...this.portals.values()];
    for (const listener of this.listeners) listener();
  }
}

const none: ReactNode[] = [];
const noneOnServer = () => none;

/** Renders the portals a host holds, where it stands in the outer tree. */
export function Portals({ host }: { host: PortalHost }) {
  return createElement(Fragment, null, ...useSyncExternalStore(host.subscribe, host.read, noneOnServer));
}

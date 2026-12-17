import type { Component } from 'vue';
import { boundary, type BoundaryOptions } from '@fluixi/core/interop';
import { vueRenderer } from './renderer.js';

/**
 * A Vue component as a Fluixi component.
 *
 * It runs as its own Vue app inside a `<fluixi-boundary>`, mounted once; later prop changes
 * update that app's props. Fluixi children reach it as the default slot. An error none of its
 * `onErrorCaptured` hooks stops goes to the nearest Fluixi `ErrorBoundary`.
 */
export function fromVue<P extends object = Record<string, unknown>>(component: Component, options?: BoundaryOptions) {
  return boundary<Component, P>(vueRenderer, component, options);
}

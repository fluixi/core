import type { ComponentProps, ComponentType } from 'react';
import { boundary, type BoundaryOptions } from '@fluixi/core/interop';
import { reactRenderer } from './renderer.js';

/**
 * A React component as a Fluixi component.
 *
 * It renders in its own React root inside a `<fluixi-boundary>`, mounted once; later prop
 * changes render that root again. Fluixi children reach it as `children`. An error no React
 * boundary inside it catches goes to the nearest Fluixi `ErrorBoundary`.
 */
export function fromReact<C extends ComponentType<any>>(component: C, options?: BoundaryOptions) {
  return boundary<C, ComponentProps<C>>(reactRenderer, component, options);
}

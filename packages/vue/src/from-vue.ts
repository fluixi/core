import type { AllowedComponentProps, Component, ComponentCustomProps, FunctionalComponent, VNodeProps } from 'vue';
import { boundary, type BoundaryOptions } from '@fluixi/core/interop';
import { vueRenderer } from './renderer.js';

/** The props a component's type declares: `$props` of a component, or a functional one's. */
type Declared<C> = [C] extends [abstract new (...args: any) => { $props: infer P }]
  ? P
  : [C] extends [FunctionalComponent<infer P, any>]
    ? P
    : never;

/** Vue's own props on every component, `key` and `ref`: they mean nothing across a boundary. */
type Own<P> = Omit<P, keyof VNodeProps | keyof ComponentCustomProps>;

/**
 * The props of a Vue component, from its type. A type that declares none of its own (the
 * `*.vue` shim plain `tsc` reads, or `Component` itself) gives loose props: `vue-tsc` reads a
 * `.vue` file's real ones, or the component can be given its type
 * (`Schedule as DefineComponent<ScheduleProps>`).
 */
export type VueProps<C> = [Declared<C>] extends [never]
  ? Record<string, unknown>
  : [keyof Omit<Own<Declared<C>>, keyof AllowedComponentProps>] extends [never]
    ? Record<string, unknown>
    : Own<Declared<C>>;

/**
 * A Vue component as a Fluixi component.
 *
 * It runs as its own Vue app inside a `<fluixi-boundary>`, mounted once; later prop changes
 * update that app's props. Fluixi children reach it as the default slot. An error none of its
 * `onErrorCaptured` hooks stops goes to the nearest Fluixi `ErrorBoundary`. Its props are the
 * component's own, emits included as `on` props.
 */
export function fromVue<C extends Component>(component: C, options?: BoundaryOptions) {
  return boundary<Component, VueProps<C> & object>(vueRenderer, component, options);
}

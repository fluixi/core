import { describe, expectTypeOf, it } from 'vitest';
import type { ComponentChild } from '@fluixi/dom';
import type { JSX } from './jsx.js';

/** The props a Fluixi tag naming `C` accepts, as TypeScript asks for them: with `C`'s own props. */
type TagProps<C extends (props: any) => unknown> = JSX.LibraryManagedAttributes<C, Parameters<C>[0]>;

/** A React function component, by what it returns: an element with `type`, `props` and `key`. */
declare function Panel(props: { title: string; children?: unknown }): { type: string; props: object; key: null };
type Children = ComponentChild | ComponentChild[] | ((item: unknown) => ComponentChild);
declare function Badge(props: { label: string; children?: Children }): ComponentChild;
/** Typed as returning `any`, as a context's `Provider` is. */
declare const Provider: (props: { value: string; children?: unknown }) => any;

describe('a component as a Fluixi tag', () => {
  it('takes Fluixi children when it can return a React element', () => {
    expectTypeOf<TagProps<typeof Panel>['children']>().toEqualTypeOf<ComponentChild | undefined>();
  });

  it("keeps a Fluixi component's own props", () => {
    expectTypeOf<TagProps<typeof Badge>>().toEqualTypeOf<{ label: string; children?: Children }>();
  });

  it("keeps the props of a component typed as returning any, as a context's Provider", () => {
    expectTypeOf<TagProps<typeof Provider>['children']>().toBeUnknown();
    // A list beside a render function, as an element's own `children` passes on.
    expectTypeOf<{ value: string; children: [Node, ComponentChild[], (item: unknown) => ComponentChild] }>().toExtend<TagProps<typeof Provider>>();
    // @ts-expect-error its own props are still checked
    expectTypeOf<{ value: number }>().toExtend<TagProps<typeof Provider>>();
  });
});

import { defineComponent, h, type DefineComponent } from 'vue';
import { describe, expectTypeOf, it } from 'vitest';
import type { JSX } from '@fluixi/jsx';
import type { ComponentChild } from '@fluixi/dom';

const Panel = defineComponent({
  props: { title: { type: String, required: true }, note: String },
  emits: { toggle: (id: string) => typeof id === 'string' },
  setup: (props) => () => h('section', props.title),
});

/** The props a Fluixi tag naming `C` accepts. */
type TagProps<C> = JSX.LibraryManagedAttributes<C, Record<string, never>>;

describe('a Vue component as a Fluixi tag', () => {
  it('takes its declared props and emits', () => {
    expectTypeOf<{ title: string; onToggle: (id: string) => void }>().toExtend<TagProps<typeof Panel>>();
    // @ts-expect-error a required prop is missing
    expectTypeOf<{ note: string }>().toExtend<TagProps<typeof Panel>>();
    // @ts-expect-error a prop of the wrong type
    expectTypeOf<{ title: number }>().toExtend<TagProps<typeof Panel>>();
  });

  it('takes Fluixi children, and no key or ref', () => {
    expectTypeOf<TagProps<typeof Panel>['children']>().toEqualTypeOf<ComponentChild | undefined>();
    expectTypeOf<TagProps<typeof Panel>>().not.toHaveProperty('key');
    expectTypeOf<TagProps<typeof Panel>>().not.toHaveProperty('ref');
  });

  it('takes any props when the type declares none', () => {
    expectTypeOf<{ rows: number[] }>().toExtend<TagProps<DefineComponent<object, object, unknown>>>();
  });

  it('leaves a Fluixi component its own props', () => {
    type Own = { label: string };
    expectTypeOf<JSX.LibraryManagedAttributes<(props: Own) => ComponentChild, Own>>().toEqualTypeOf<Own>();
  });
});

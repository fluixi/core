import { defineComponent, h } from 'vue';
import { describe, expectTypeOf, it } from 'vitest';
import type { ComponentChild } from '@fluixi/dom';
import { fromVue } from './from-vue.js';

const Panel = defineComponent({ props: { title: String }, setup: (props, { slots }) => () => h('section', null, [props.title, slots.default?.()]) });

describe('fromVue props', () => {
  it('takes Fluixi children as the default slot', () => {
    const Wrapped = fromVue<{ title: string; children?: string }>(Panel);
    type Props = Parameters<typeof Wrapped>[0];
    expectTypeOf<Props['children']>().toEqualTypeOf<ComponentChild | undefined>();
    expectTypeOf<{ title: string; children: Node }>().toExtend<Props>();
    // @ts-expect-error the declared props are still checked
    expectTypeOf<{ title: number }>().toExtend<Props>();
  });
});

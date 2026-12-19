import { defineComponent, h, type Component, type DefineComponent, type FunctionalComponent } from 'vue';
import { describe, expectTypeOf, it } from 'vitest';
import type { ComponentChild } from '@fluixi/dom';
import { fromVue } from './from-vue.js';

const Panel = defineComponent({
  props: { title: { type: String, required: true }, note: String },
  emits: { toggle: (id: string) => typeof id === 'string' },
  setup: (props, { slots }) => () => h('section', null, [props.title, slots.default?.()]),
});

type PropsOf<T extends (...args: any) => any> = Parameters<T>[0];

describe('fromVue props', () => {
  it('reads the props the component declares', () => {
    type Props = PropsOf<typeof Wrapped>;
    const Wrapped = fromVue(Panel);
    expectTypeOf<{ title: string }>().toExtend<Props>();
    expectTypeOf<{ title: string; note: string }>().toExtend<Props>();
    // @ts-expect-error a required prop is missing
    expectTypeOf<{ note: string }>().toExtend<Props>();
    // @ts-expect-error a prop of the wrong type
    expectTypeOf<{ title: number }>().toExtend<Props>();
  });

  it('takes its emits as on props', () => {
    type Props = PropsOf<typeof Wrapped>;
    const Wrapped = fromVue(Panel);
    expectTypeOf<{ title: string; onToggle: (id: string) => void }>().toExtend<Props>();
    // @ts-expect-error the emit's payload is typed
    expectTypeOf<{ title: string; onToggle: (id: number) => void }>().toExtend<Props>();
  });

  it('takes Fluixi children as the default slot, and no key or ref', () => {
    type Props = PropsOf<typeof Wrapped>;
    const Wrapped = fromVue(Panel);
    expectTypeOf<Props['children']>().toEqualTypeOf<ComponentChild | undefined>();
    expectTypeOf<{ title: string; children: Node }>().toExtend<Props>();
    expectTypeOf<Props>().not.toHaveProperty('key');
    expectTypeOf<Props>().not.toHaveProperty('ref');
  });

  it('reads a functional component and a typed component', () => {
    const Badge: FunctionalComponent<{ tone: 'ok' | 'bad' }> = (props) => h('i', props.tone);
    expectTypeOf<{ tone: 'ok' }>().toExtend<PropsOf<ReturnType<typeof fromVue<typeof Badge>>>>();
    // @ts-expect-error not one of the tones
    expectTypeOf<{ tone: 'meh' }>().toExtend<PropsOf<ReturnType<typeof fromVue<typeof Badge>>>>();
    const Typed = {} as DefineComponent<{ rows: string[] }>;
    // @ts-expect-error the type given to the component is checked
    expectTypeOf<{ rows: number }>().toExtend<PropsOf<ReturnType<typeof fromVue<typeof Typed>>>>();
  });

  it('gives loose props when the type declares none', () => {
    const Shimmed = {} as DefineComponent<object, object, unknown>;
    const Any = {} as Component;
    expectTypeOf<{ rows: number[] }>().toExtend<PropsOf<ReturnType<typeof fromVue<typeof Shimmed>>>>();
    expectTypeOf<{ rows: number[] }>().toExtend<PropsOf<ReturnType<typeof fromVue<typeof Any>>>>();
  });
});

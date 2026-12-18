import { describe, expectTypeOf, it } from 'vitest';
import { toVue } from './to-vue.js';

function Item<TValue = string>(props: { value: TValue; label?: string }) {
  return props.label;
}

function Empty() {
  return null;
}

describe('toVue', () => {
  it('takes a generic component', () => {
    expectTypeOf(toVue(Item)).not.toBeNever();
  });

  it('takes a component without props', () => {
    expectTypeOf(toVue(Empty)).not.toBeNever();
  });
});

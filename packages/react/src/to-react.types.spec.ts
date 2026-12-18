import { createElement, type ComponentProps, type ReactNode } from 'react';
import { describe, expectTypeOf, it } from 'vitest';
import type { ComponentChild } from '@fluixi/dom';
import { toReact } from './to-react.js';

function Card(props: { tone?: 'plain' | 'raised'; children?: ComponentChild }) {
  return props.children;
}

function Item<TValue = string>(props: { value: TValue; label?: string }) {
  return props.label;
}

describe('toReact props', () => {
  it('takes React children where the Fluixi component takes ComponentChild', () => {
    const UiCard = toReact(Card);
    type Props = ComponentProps<typeof UiCard>;
    expectTypeOf<Props['children']>().toEqualTypeOf<ReactNode | undefined>();
    createElement(UiCard, { tone: 'raised' }, createElement('p'), createElement('p'));
    // @ts-expect-error the Fluixi component's own props are still checked
    createElement(UiCard, { tone: 'flat' });
  });

  it('reads the props of a generic component', () => {
    const UiItem = toReact(Item);
    createElement(UiItem, { value: 'apple', label: 'Apple' });
    // @ts-expect-error a required prop is still required
    createElement(UiItem, { label: 'Apple' });
  });
});

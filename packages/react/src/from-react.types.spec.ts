import { createElement, type ReactNode } from 'react';
import { describe, expectTypeOf, it } from 'vitest';
import type { ComponentChild } from '@fluixi/dom';
import { fromReact } from './from-react.js';

function Panel(props: { title: string; children?: ReactNode }) {
  return createElement('section', null, props.title, props.children);
}

function Choice(props: { kind: 'one'; value: string } | { kind: 'many'; values: string[] }) {
  return createElement('span', null, props.kind);
}

describe('fromReact props', () => {
  it('takes Fluixi children where the React component takes ReactNode', () => {
    type Props = Parameters<ReturnType<typeof fromReact<typeof Panel>>>[0];
    expectTypeOf<Props['children']>().toEqualTypeOf<ComponentChild | undefined>();
    expectTypeOf<{ title: string; children: [Node, () => string] }>().toExtend<Props>();
    // @ts-expect-error the React component's own props are still checked
    expectTypeOf<{ title: number }>().toExtend<Props>();
  });

  it('keeps each shape of a union of props', () => {
    type Props = Parameters<ReturnType<typeof fromReact<typeof Choice>>>[0];
    expectTypeOf<{ kind: 'many'; values: string[] }>().toExtend<Props>();
    // @ts-expect-error a field of the other shape
    expectTypeOf<{ kind: 'one'; values: string[] }>().toExtend<Props>();
  });
});

import { describe, it, expectTypeOf } from 'vitest';
import type { ShowProps } from './show.js';
import type { MatchProps } from './switch.js';

type Booking = { guest: string; nights: number };

describe('Show and Match function children', () => {
  it('receive the value, typed from when', () => {
    const show: ShowProps<Booking | undefined> = {
      when: undefined,
      children: (done) => {
        expectTypeOf(done).toEqualTypeOf<Booking>();
        return done.guest;
      },
    };
    const match: MatchProps<Booking | null> = {
      when: null,
      children: (done) => {
        expectTypeOf(done).toEqualTypeOf<Booking>();
        return done.nights;
      },
    };
    expectTypeOf(show).not.toBeAny();
    expectTypeOf(match).not.toBeAny();
  });

  it('refuse calling the value as an accessor', () => {
    const show: ShowProps<Booking | undefined> = {
      when: undefined,
      // @ts-expect-error the child gets the value, not a function
      children: (done) => done().guest,
    };
    const match: MatchProps<Booking | undefined> = {
      when: undefined,
      // @ts-expect-error the child gets the value, not a function
      children: (done) => done().guest,
    };
    expectTypeOf(show).not.toBeAny();
    expectTypeOf(match).not.toBeAny();
  });

  it('still take plain children', () => {
    const text: ShowProps<boolean> = { when: true, children: 'Booked' };
    const nodes: ShowProps<number> = { when: 1, children: [document.createElement('p'), 'and text'] };
    const reactive: MatchProps<boolean> = { when: true, children: () => 'later' };
    expectTypeOf(text).not.toBeAny();
    expectTypeOf(nodes).not.toBeAny();
    expectTypeOf(reactive).not.toBeAny();
  });
});

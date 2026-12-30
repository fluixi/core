/** The handles core's own `signal`, `memo` and `resource` return can be named from core. */
import { describe, expectTypeOf, it } from 'vitest';
import { memo, resource, signal } from '../index.js';
import type { MemoHandle, QueryHandle, QueryPagesHandle, ResourceHandle, SignalHandle } from '../index.js';
import type { SignalHandle as ServerSignalHandle } from './server/index.js';

describe('handle types', () => {
  it('type a prop that receives a handle', () => {
    const open: SignalHandle<boolean> = signal(false);
    const label: MemoHandle<string> = memo(() => (open() ? 'open' : 'closed'));
    const user: ResourceHandle<string> = resource(async () => 'Awa');
    expectTypeOf(open.set).toBeFunction();
    expectTypeOf(label()).toEqualTypeOf<string>();
    expectTypeOf<ReturnType<typeof user>>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ServerSignalHandle<number>>().toEqualTypeOf<SignalHandle<number>>();
    expectTypeOf<ReturnType<QueryPagesHandle<string>>>().toEqualTypeOf<ReturnType<QueryHandle<{ pages: string[] }>>>();
  });
});

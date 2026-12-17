import { getCurrentScope, onScopeDispose, shallowRef, type ShallowRef } from 'vue';
import { createRoot, effect, untrack, type Accessor } from '@fluixi/reactive';

/**
 * Reads a Fluixi signal or memo in a Vue component as a ref that follows it.
 *
 * The value stays in Fluixi: write it through the signal's own setter.
 */
export function useSignal<T>(source: Accessor<T>): Readonly<ShallowRef<T>> {
  const value = shallowRef(untrack(source)) as ShallowRef<T>;
  const dispose = createRoot((done) => {
    effect(() => {
      value.value = source();
    });
    return done;
  });
  if (getCurrentScope()) onScopeDispose(dispose);
  return value;
}

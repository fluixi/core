import { useCallback, useSyncExternalStore } from 'react';
import { createRoot, effect, untrack, type Accessor } from '@fluixi/reactive';

/**
 * Reads a Fluixi signal or memo in a React component, which renders again when it changes.
 *
 * The value stays in Fluixi: write it through the signal's own setter.
 */
export function useSignal<T>(source: Accessor<T>): T {
  const subscribe = useCallback(
    (notify: () => void) =>
      createRoot((dispose) => {
        let first = true;
        effect(() => {
          source();
          if (first) first = false;
          else notify();
        });
        return dispose;
      }),
    [source],
  );
  const read = () => untrack(source);
  return useSyncExternalStore(subscribe, read, read);
}

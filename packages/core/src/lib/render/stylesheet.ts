/**
 * Content that needs a stylesheet loaded on demand, shown only once the stylesheet applies.
 *
 * ```tsx
 * <Stylesheet load={() => import('chart-lib/chart.css')} fallback={<Spinner />}>
 *   <Chart />
 * </Stylesheet>
 * ```
 *
 * On the server it waits for the stylesheet's module and records it, so the host links it in the
 * head before the content (see `lazy`, which does the same for a component's own chunk). While
 * the page hydrates, the content shows at once: the server linked the stylesheet. Rendered later
 * in the browser, `fallback` shows until the stylesheet has loaded; Vite's import resolves then,
 * and skips a stylesheet the page already links.
 */
import { collectModule, isHydrating, isServer } from '@fluixi/dom';
import { createMemo, createResource, createSignal } from '@fluixi/reactive/signal';
import { moduleIdOf } from './module-ids.js';

export interface StylesheetProps {
  /** The stylesheet, as a dynamic import: `() => import('chart-lib/chart.css')`. */
  load: () => Promise<unknown>;
  /** Shown while the stylesheet loads, in the browser only. */
  fallback?: unknown;
  children?: unknown;
}

export function Stylesheet(props: StylesheetProps): unknown {
  // Hydrating server content: the server linked the stylesheet already, and waiting would
  // put the fallback over content that is there.
  if (!isServer() && isHydrating()) {
    void props.load().catch(() => undefined);
    return props.children;
  }
  // On the server, a resource, so the render waits for it; in the browser, a plain flag, so
  // the fallback shows instead of suspending to a boundary above.
  let ready: () => boolean | undefined;
  if (isServer()) {
    const [loaded] = createResource(
      () =>
        props.load().then(
          (mod) => {
            const id = moduleIdOf(mod);
            if (id) collectModule(id);
            return true;
          },
          // A stylesheet that fails to load does not hold the content back for good.
          () => true,
        ),
      // Nothing for the client in it: it loads the stylesheet itself.
      { transport: false },
    );
    ready = loaded;
  } else {
    const [loaded, setLoaded] = createSignal(false);
    void props.load().then(
      () => setLoaded(true),
      () => setLoaded(true),
    );
    ready = loaded;
  }
  return createMemo(() => {
    if (ready()) return props.children;
    // On the server nothing is built in the meantime: the content's elements must be created
    // as the client creates them when it hydrates, or their keys would not match.
    return isServer() ? undefined : (props.fallback ?? null);
  });
}

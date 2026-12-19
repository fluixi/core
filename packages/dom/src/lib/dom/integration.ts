// createComponent lives here. It used to live in core and be registered through the
// slot below, which left the runtime with a fallback that re-invoked a component on
// every read, a list rebuilt every node whenever it changed, and only for consumers
// who had not loaded core. The slot stays so a host can still override it.

import { untrack, isSignal, reportReactiveProps } from '@fluixi/reactive';
import { createMemo, getOwner, runWithOwner } from '@fluixi/reactive/signal';
import { asComponent } from '../component/modifiers.js';
import { hydrationKeys } from './hydration-state.js';
import type { CreateComponentReturnType } from './types.js';
import { isDevelopment } from './dev-env.js';
// `__DEV__` is folded by a build that defines it, so a bundler drops the devtools reporting it
// guards; without it the check reads NODE_ENV. Written inline at each use.
declare const __DEV__: boolean | undefined;

type CreateComponentFn = (fn: () => any, props?: any) => any;

// On globalThis so every bundled copy shares the slot.
const _slotKey = '__fx_dom_create_component__';
const _slot: { fn: CreateComponentFn | null; adapters?: ComponentAdapter[]; adapt?: ComponentAdapter } =
  ((globalThis as any)[_slotKey] ??= { fn: null });

export interface IntegrationOptions {
  // Only createComponent is read; rest ignored (kept for old callers).
  signalSystem?: { createComponent?: CreateComponentFn } & Record<string, any>;
  storeSystem?: Record<string, any>;
}

export function registerCreateComponent(createComponent: CreateComponentFn): void {
  _slot.fn = createComponent;
}

// Old init entry, now just picks createComponent off the passed system.
export function initializeIntegration(options: IntegrationOptions = {}): void {
  const cc = options.signalSystem?.createComponent;
  if (cc) _slot.fn = cc;
}

/**
 * Makes a component of another framework a Fluixi one, or returns undefined for a value it does
 * not recognise. The same value must give the same component each time.
 */
export type ComponentAdapter = (value: object) => ((props: any) => any) | undefined;

/**
 * Lets `createComponent` render components of another framework that reach it as values (through
 * `Dynamic`, a map, a prop). `@fluixi/vue` registers one for Vue components when it loads.
 */
export function registerComponentAdapter(adapter: ComponentAdapter): void {
  const adapters = (_slot.adapters ??= []);
  if (!adapters.includes(adapter)) adapters.push(adapter);
  // Installed only here, so a page that registers none pays one property read per component.
  _slot.adapt ??= adapted;
}

/** What a component object of a framework without a registered adapter looks like, and its package. */
const UNADAPTED: readonly { looksLike: (value: Record<string, unknown>) => boolean; framework: string; adapter: string }[] = [
  {
    framework: 'Vue',
    adapter: '@fluixi/vue',
    looksLike: (v) => typeof v.setup === 'function' || typeof v.render === 'function' || typeof v.template === 'string' || '__asyncLoader' in v,
  },
];

function adapted(value: object): ((props: any) => any) | undefined {
  for (const adapter of _slot.adapters!) {
    const component = adapter(value);
    if (component) return component;
  }
  return undefined;
}

/**
 * In development, what a component returned when it is a React element: a React component the
 * compiler did not wrap, which renders nothing in Fluixi and runs its hooks outside React.
 */
function refuseReactElement(Comp: (props?: any) => any, out: unknown): unknown {
  const kind = out !== null && typeof out === 'object' ? (out as { $$typeof?: unknown }).$$typeof : undefined;
  if (typeof kind === 'symbol' && kind.description?.startsWith('react.')) {
    const name = Comp.name || 'A component';
    throw new Error(
      `<${name}> is a React component, rendered as a Fluixi one. List its files in frameworks.react ` +
        `(or its package in frameworks.react.packages) so the compiler wraps it, or wrap it with fromReact.`,
    );
  }
  return out;
}

/**
 * Set by the compiler on the props of a component whose children are only text and expressions
 * with no markup written in them. A component of another framework reads those children on the
 * server too, and when they come out as text, renders them as its own.
 */
export const TEXT_CHILDREN: unique symbol = Symbol.for('fluixi.textChildren') as never;

/** In development, a component object no adapter took: named, with the package that adapts it. */
function refuseUnadapted(value: object): void {
  const known = UNADAPTED.find((entry) => entry.looksLike(value as Record<string, unknown>));
  if (known) throw new Error(`A ${known.framework} component reached Fluixi as a value, and nothing adapts it: import ${known.adapter} in the app.`);
}

export function createComponent<T extends (props?: any) => any, U = any>(
  Comp: T,
  props?: U | undefined,
): CreateComponentReturnType<T, U> {
  if (typeof Comp === 'object' && Comp) {
    const component = _slot.adapt?.(Comp);
    if (component) Comp = component as T;
    else if (typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment()) refuseUnadapted(Comp);
  }
  // Before anything the component builds, now or in a memo later: its hydration keys.
  const scope = hydrationKeys()?.scope() as Parameters<typeof runWithOwner>[0] | null | undefined;
  if (scope) return runWithOwner(scope, () => build(Comp, props));
  return build(Comp, props);
}

function build<T extends (props?: any) => any, U = any>(Comp: T, props?: U): CreateComponentReturnType<T, U> {
  if (_slot.fn) return _slot.fn(Comp, props);

  // Untracked: a component reading a signal while it is created must not make its
  // caller depend on that signal, or the caller re-runs and rebuilds the subtree.
  //
  // In development the component also runs inside a memo of its own, read at once: it is built
  // right here as in production, and the memo is only a node devtools can show, named by the
  // compiler's mark just before this call and holding the props. It reads nothing, so it never
  // runs again.
  // A hot proxy gets none: it builds its component through here itself, and that one is the node.
  if ((typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment()) && props) warnOnRepeatedChildren(Comp, props);
  const component =
    typeof Comp !== 'function'
      ? Comp
      : (typeof __DEV__ !== 'undefined' ? __DEV__ : isDevelopment()) && !(Comp as any)[Symbol.for('fluixi.hotProxy')]
        ? untrack(createMemo(() => {
            if (props) reportReactiveProps(props);
            return untrack(() => refuseReactElement(Comp, Comp(props)));
          }))
        : untrack(() => Comp(props));

  // Primitives cannot carry properties, and a signal must not be stamped as a
  // component or the runtime caches it as a static thunk.
  const nameable =
    component != null && (typeof component === 'function' || typeof component === 'object');
  if (nameable) {
    // The name goes on whatever came back, reactive or not. Only `asComponent` has to skip a
    // signal, the runtime would cache it as a static thunk. Nothing reads `$name` but a
    // watcher, and skipping it there hid every component that returns another one: an App
    // whose whole body is `<Router/>` was named nowhere.
    try {
      (component as any)['$name'] = (Comp as any)?.name;
    } catch {
      /* frozen or exotic object */
    }
  }
  if (nameable && !isSignal(component)) {
    return asComponent(component) as CreateComponentReturnType<T, U>;
  }
  return component as CreateComponentReturnType<T, U>;
}

export const intergartionInitialized = (): boolean => _slot.fn !== null;
export const isIntegrationInitialized = (): boolean => _slot.fn !== null;

export function resetIntegration(): void {
  _slot.fn = null;
}

/**
 * Each read of `props.children` builds the children again: the compiler calls components where
 * they are written, inside the getter. A second read under the same owner builds a second copy
 * where one was meant, whether it is two reads in a row or an effect or memo that reads it again
 * each time it runs. Control flow reads again on purpose, under a new owner each time a branch
 * comes back, and a render function builds nothing until it is called.
 */
function warnOnRepeatedChildren(Comp: unknown, props: object): void {
  const descriptor = Object.getOwnPropertyDescriptor(props, 'children');
  if (!descriptor?.get || !descriptor.configurable) return;
  const read = descriptor.get;
  const readers = new WeakSet<object>();
  let warned = false;
  // Settled on the first read: a getter returns a render function every time, or never.
  let returnsFunction = false;
  Object.defineProperty(props, 'children', {
    ...descriptor,
    get() {
      const owner = getOwner();
      if (owner && !returnsFunction) {
        if (readers.has(owner) && !warned) {
          warned = true;
          const name = (Comp as { name?: string })?.name || 'A component';
          console.warn(
            `[fluixi] ${name} read props.children again where it had already built them. Each read ` +
              'builds the children again: read it once into a local, or resolve it with ' +
              'readChildren(() => props.children). Reading it inside an effect or memo rebuilds ' +
              'the children each time it runs.',
          );
        }
        readers.add(owner);
      }
      const value = read.call(this);
      if (typeof value === 'function') returnsFunction = true;
      return value;
    },
  });
}

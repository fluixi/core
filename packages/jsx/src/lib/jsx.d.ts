import type { Accessor } from '@fluixi/reactive/signal';

// Element attribute types live in @fluixi/dom: they describe the DOM, not JSX
// syntax, so html`` tooling can read them without depending on this package.
// Re-exported here so `JSX.HTMLAttributes` and friends keep working unchanged.
import type * as A from '@fluixi/dom/attributes';

export type { Reactive, RefCallback } from '@fluixi/dom/attributes';

export namespace JSX {
  // ============================================================================
  // Element
  // ============================================================================

  export type Element = A.FxElement;


  export type Reactive<T> = A.Reactive<T>;
  export type RefCallback<T> = A.RefCallback<T>;
  export type HTMLDir = A.HTMLDir;
  export type HTMLAutocapitalize = A.HTMLAutocapitalize;
  export type HTMLInputMode = A.HTMLInputMode;
  export type HTMLFormEncType = A.HTMLFormEncType;
  export type HTMLFormMethod = A.HTMLFormMethod;
  export type HTMLCrossOrigin = A.HTMLCrossOrigin;
  export type HTMLReferrerPolicy = A.HTMLReferrerPolicy;
  export type CSSProperties = A.CSSProperties;
  export type AriaAttributes = A.AriaAttributes;
  export type DOMAttributes<T = Element> = A.DOMAttributes<T>;
  export type HTMLAttributes<T = HTMLElement> = A.HTMLAttributes<T>;
  export type AnchorHTMLAttributes<T = HTMLAnchorElement> = A.AnchorHTMLAttributes<T>;
  export type AreaHTMLAttributes<T = HTMLAreaElement> = A.AreaHTMLAttributes<T>;
  export type BaseHTMLAttributes<T = HTMLBaseElement> = A.BaseHTMLAttributes<T>;
  export type BlockquoteHTMLAttributes<T = HTMLQuoteElement> = A.BlockquoteHTMLAttributes<T>;
  export type ButtonHTMLAttributes<T = HTMLButtonElement> = A.ButtonHTMLAttributes<T>;
  export type CanvasHTMLAttributes<T = HTMLCanvasElement> = A.CanvasHTMLAttributes<T>;
  export type ColHTMLAttributes<T = HTMLTableColElement> = A.ColHTMLAttributes<T>;
  export type ColgroupHTMLAttributes<T = HTMLTableColElement> = A.ColgroupHTMLAttributes<T>;
  export type DataHTMLAttributes<T = HTMLDataElement> = A.DataHTMLAttributes<T>;
  export type DetailsHTMLAttributes<T = HTMLDetailsElement> = A.DetailsHTMLAttributes<T>;
  export type DialogHTMLAttributes<T = HTMLDialogElement> = A.DialogHTMLAttributes<T>;
  export type EmbedHTMLAttributes<T = HTMLEmbedElement> = A.EmbedHTMLAttributes<T>;
  export type FieldsetHTMLAttributes<T = HTMLFieldSetElement> = A.FieldsetHTMLAttributes<T>;
  export type FormHTMLAttributes<T = HTMLFormElement> = A.FormHTMLAttributes<T>;
  export type IframeHTMLAttributes<T = HTMLIFrameElement> = A.IframeHTMLAttributes<T>;
  export type ImgHTMLAttributes<T = HTMLImageElement> = A.ImgHTMLAttributes<T>;
  export type InputHTMLAttributes<T = HTMLInputElement> = A.InputHTMLAttributes<T>;
  export type KeygenHTMLAttributes<T = HTMLElement> = A.KeygenHTMLAttributes<T>;
  export type LabelHTMLAttributes<T = HTMLLabelElement> = A.LabelHTMLAttributes<T>;
  export type LiHTMLAttributes<T = HTMLLIElement> = A.LiHTMLAttributes<T>;
  export type LinkHTMLAttributes<T = HTMLLinkElement> = A.LinkHTMLAttributes<T>;
  export type MapHTMLAttributes<T = HTMLMapElement> = A.MapHTMLAttributes<T>;
  export type MediaHTMLAttributes<T = HTMLMediaElement> = A.MediaHTMLAttributes<T>;
  export type MetaHTMLAttributes<T = HTMLMetaElement> = A.MetaHTMLAttributes<T>;
  export type MeterHTMLAttributes<T = HTMLMeterElement> = A.MeterHTMLAttributes<T>;
  export type ModHTMLAttributes<T = HTMLModElement> = A.ModHTMLAttributes<T>;
  export type ObjectHTMLAttributes<T = HTMLObjectElement> = A.ObjectHTMLAttributes<T>;
  export type OlHTMLAttributes<T = HTMLOListElement> = A.OlHTMLAttributes<T>;
  export type OptgroupHTMLAttributes<T = HTMLOptGroupElement> = A.OptgroupHTMLAttributes<T>;
  export type OptionHTMLAttributes<T = HTMLOptionElement> = A.OptionHTMLAttributes<T>;
  export type OutputHTMLAttributes<T = HTMLOutputElement> = A.OutputHTMLAttributes<T>;
  export type ParamHTMLAttributes<T = HTMLParamElement> = A.ParamHTMLAttributes<T>;
  export type ProgressHTMLAttributes<T = HTMLProgressElement> = A.ProgressHTMLAttributes<T>;
  export type ScriptHTMLAttributes<T = HTMLScriptElement> = A.ScriptHTMLAttributes<T>;
  export type SelectHTMLAttributes<T = HTMLSelectElement> = A.SelectHTMLAttributes<T>;
  export type SlotHTMLAttributes<T = HTMLSlotElement> = A.SlotHTMLAttributes<T>;
  export type SourceHTMLAttributes<T = HTMLSourceElement> = A.SourceHTMLAttributes<T>;
  export type StyleHTMLAttributes<T = HTMLStyleElement> = A.StyleHTMLAttributes<T>;
  export type TableHTMLAttributes<T = HTMLTableElement> = A.TableHTMLAttributes<T>;
  export type TdHTMLAttributes<T = HTMLTableDataCellElement> = A.TdHTMLAttributes<T>;
  export type TextareaHTMLAttributes<T = HTMLTextAreaElement> = A.TextareaHTMLAttributes<T>;
  export type ThHTMLAttributes<T = HTMLTableHeaderCellElement> = A.ThHTMLAttributes<T>;
  export type TimeHTMLAttributes<T = HTMLTimeElement> = A.TimeHTMLAttributes<T>;
  export type TrackHTMLAttributes<T = HTMLTrackElement> = A.TrackHTMLAttributes<T>;
  export type VideoHTMLAttributes<T = HTMLVideoElement> = A.VideoHTMLAttributes<T>;
  export type AudioHTMLAttributes<T = HTMLAudioElement> = A.AudioHTMLAttributes<T>;
  export type SVGAttributes<T = SVGElement> = A.SVGAttributes<T>;

  // ============================================================================
  // Intrinsic Elements
  // ============================================================================

  // The namespace an app actually compiles against, through `jsxImportSource`. Without the
  // custom-element map here a declared element's props and events were never typed.
  export interface IntrinsicElements extends A.IntrinsicElements, JSXCustomElements {}

  export interface ElementChildrenAttribute {
    children: {};
  }

  // Accepted on every component, whatever its own props: the `load:` directives.
  export interface IntrinsicAttributes extends LoadAttributes {}

  // A Vue or React component as a tag takes its own props; a Fluixi component keeps the ones it declares.
  export type LibraryManagedAttributes<C, P> = ManagedAttributes<C, P>;

  // What a tag may name: an element, a Fluixi component, or a React or Vue component, which the
  // compiler wraps when its import comes from the app's `frameworks`.
  export type ElementType = TagType;
}

/** Vue's own props on every component: they mean nothing across the boundary the compiler adds. */
type VueOwnKeys =
  | 'key' | 'ref' | 'ref_for' | 'ref_key'
  | 'onVnodeBeforeMount' | 'onVnodeMounted' | 'onVnodeBeforeUpdate' | 'onVnodeUpdated'
  | 'onVnodeBeforeUnmount' | 'onVnodeUnmounted';

/** DOM listeners by event name, as `onClick`. */
type VueListeners = { [K in keyof HTMLElementEventMap as `on${Capitalize<K>}`]?: (event: HTMLElementEventMap[K]) => void };

/**
 * What Vue passes through to a component's root element when the component does not declare it
 * (`inheritAttrs`): listeners and the global attributes.
 */
type VueFallthrough = VueListeners & {
  id?: string;
  title?: string;
  role?: string;
  tabindex?: number | string;
  hidden?: boolean;
  lang?: string;
  dir?: string;
  [key: `aria-${string}`]: string | number | boolean | undefined;
  [key: `data-${string}`]: string | number | boolean | undefined;
};

/** A React element, by shape: Fluixi's own children never have all three. */
type ReactElementLike = { readonly type: unknown; readonly props: unknown; readonly key: unknown };

/** What a React function component returns. */
type ReactNodeLike = ReactElementLike | string | number | bigint | boolean | null | undefined | Iterable<unknown> | PromiseLike<unknown>;

type TagType =
  | string
  | ((props: any) => A.FxElement)
  | ((props: any) => ReactNodeLike)
  | (abstract new (...args: any) => unknown);

/** The props a React component takes across `fromReact`: its own, with Fluixi children. */
type ReactTagProps<P> = Omit<P, 'children' | 'ref' | 'key'> & { children?: A.FxElement };

/**
 * The props of a tag. A React function component, one that can return a React element, takes
 * its own props with Fluixi children. A Vue component (a constructor whose instances carry `$props`) takes what
 * `fromVue` gives it: its declared props, emits as `on` props, Fluixi children as the default
 * slot, and what Vue passes through to its root element. A type declaring none of its own, the
 * `.vue` shim plain `tsc` reads, takes any props. A component typed as returning `any`, as a
 * context's `Provider` is, says nothing about React and keeps its own props.
 */
type ManagedAttributes<C, P> = [C] extends [abstract new (...args: any) => { $props: infer V }]
  ? ([keyof Omit<V, VueOwnKeys | 'class' | 'style'>] extends [never] ? Record<string, unknown> : Omit<V, VueOwnKeys | 'children'> & Omit<VueFallthrough, keyof V>) & {
      children?: A.FxElement;
    }
  : [C] extends [(props: infer R) => infer Out]
    ? 0 extends 1 & Out
      ? P
      : [Extract<Out, ReactElementLike>] extends [never]
        ? P
        : ReactTagProps<R>
    : P;

/**
 * When a component's code is fetched: the `load:` directive on its tag. The compiler reads it
 * and leaves it out of the props, so the component never sees it.
 */
export interface LoadAttributes {
  /** Fetch with the page, as without a directive. */
  'load:eager'?: true;
  /** Fetch when the main thread is free. */
  'load:idle'?: true;
  /** Fetch when it comes into view; a margin such as `"200px"` fetches that far ahead. */
  'load:visible'?: true | string;
  /** Fetch on the first interaction with it; a value names the events, comma-separated. */
  'load:interaction'?: true | string;
  /** Fetch while the media query matches. */
  'load:media'?: string;
  /** Never fetch in the browser: the server's HTML is the component. */
  'load:never'?: true;
  /** Browser only: not rendered or imported on the server, then fetched once the page runs. */
  'load:client'?: true;
}


/**
 * Where a custom element declares what JSX accepts on its tag.
 *
 * Augmented instead of `JSX.IntrinsicElements` directly, which an eslint namespace rule
 * rejects. `ElementAttributes` from @fluixi/web-components derives the members from the
 * element's prop schema, so the list is written once.
 *
 * @example
 * ```ts
 * declare global {
 *   interface JSXCustomElements {
 *     'my-counter': ElementAttributes<typeof props, { change: { value: number } }>;
 *   }
 * }
 * ```
 */
declare global {
  // Declared globally so an app augments it without importing anything. Not also exported
  // from this module: inside it, a local interface of the same name would shadow the global
  // one, and the exported JSX namespace below would read the empty local copy.
  // eslint-disable-next-line @typescript-eslint/no-empty-interface
  interface JSXCustomElements {}

  // Each name declared once, off the element types themselves.
  //
  // These used to be a type alias and an interface of the same name, where the interface
  // extended `JSX.X`: which inside `declare global { namespace JSX }` is the name being
  // declared. Extending itself makes it empty, so `JSX.IntrinsicElements` had no elements in
  // it and every `<div>` in an application was "Property 'div' does not exist".
  //
  // `Element` stays an alias, and exactly what the dom can insert: a node, a string, a list,
  // a function returning one. An interface cannot extend that union, and widening it, even
  // by one member: makes `<b/>` unassignable to a `children` typed ComponentChild, which is
  // the error every nested element produced.
  namespace JSX {
    type Element = A.FxElement;
    interface IntrinsicElements extends A.IntrinsicElements, JSXCustomElements {}
    interface ElementChildrenAttribute {
      children: {};
    }
    interface IntrinsicAttributes extends LoadAttributes {}
    type LibraryManagedAttributes<C, P> = ManagedAttributes<C, P>;
    type ElementType = TagType;
  }
}



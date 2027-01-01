# @fluixi/vue

## 1.0.0-alpha.123

## 1.0.0-alpha.122

### Patch Changes

- 75dc1d8: **Breaking:** `hydrate()` no longer takes `{ scope: true }`. Call `scopeEvents(el)` from `@fluixi/dom` after `hydrate(code, el)`, and call the function it returns on dispose.

## 1.0.0-alpha.121

### Minor Changes

- d0bcf79: `toReact` and `toVue` components inside the React children or Vue slot of another one now read its Fluixi context and mount where it reads its children, mounting again when it reads them again.
- 3f584de: The boundary a guest places a component's children in now carries `data-fx-slot` in the browser, as it already did in the server HTML of `toReact`, and new `createSlot` and `SLOT_ATTRIBUTE` exports are available from `@fluixi/core/interop`.
- ffa1a5e: `setupReactRoots(Component)` now places the app's providers around every React root, `setupVueApps(fn)` now runs on every Vue app for `app.use(vuetify)`, start now registers `src/react.setup.tsx` and `src/vue.setup.ts` when present (or `frameworks.<name>.setup`, and `setup: false` turns that off), and `frameworks: { react: true }` now takes React's files from `src/react/`.
- 003ed3c: A React or Vue component placed inside the Fluixi children of another component of its framework now renders into that outer tree as a portal/teleport, allowing React context and Vue provide/inject to reach it, and `toReact` and `toVue` pass the host app's context down.
- 9b3068c: `fromReact` and `fromVue` no longer accept a `hydrate` option; a guest hydrates with the page and you can defer it by adding `load:visible` or `load:idle` on its tag. `toReact` and `toVue` keep their `hydrate` option.
- ffa1a5e: Each top-level root now receives a unique prefix for `useId` ids, ensuring that two React or Vue guests on one page generate distinct ids on the server and during hydration, and the renderer receives this id in mount options and as the fourth argument of `renderToString`.
- dec32e4: A React or Vue component whose children are only text now renders on the server and receives that text as its children (React) or default slot (Vue), with the compiler marking those children using the new `TEXT_CHILDREN` symbol from `@fluixi/dom`. Children with markup still render in the browser only.
- 3850687: `fromVue` now reads its props from the Vue component type, with the component's emits as `on` props. Remove the type argument: `fromVue(c)` instead of `fromVue<Props>(c)`. Plain `tsc` reads a `.vue` file through a shim that declares no props; check with `vue-tsc`, or import the component as `DefineComponent<Props>`.
- e300bc7: The default slot of a `toVue` component now renders on the server inside the component's markup, and Vue renders it again in place when the component hydrates.
- c4a6cb5: The new `registerComponentAdapter` lets `createComponent` render a component object of another framework through the registered adapter, and `@fluixi/vue` registers one on load so a Vue component passed to Dynamic or via a prop renders, while in development a Vue component without an adapter throws an error naming `@fluixi/vue`.
- c4a6cb5: `fromReact`, `fromVue`, `toReact` and `toVue` now hydrate as soon as the page runs by default, and you can pass `hydrate: 'idle'` to retain the previous idle-time behavior.

### Patch Changes

- 6cd11af: `toReact` and `toVue` now accept generic Fluixi components such as `SelectItem` and `Table`, reading props from the component type, and `toReact` now treats React elements as children when the Fluixi component defines children as `ComponentChild`.
- ba84c18: Vue components imported from `.vue` files and used as tags in `html` templates now render and hydrate, with the compiler inserting the `@fluixi/vue` import that registers the adapter; the package no longer declares itself free of side effects.
- 003ed3c: `toVue` server render now sends the Fluixi markup among the Vue siblings, opened by `<template data-fx>` and closed by a comment without a `<fluixi-boundary>`, and `whenTriggered` now accepts a list of nodes.

## 1.0.0-alpha.120

### Minor Changes

- 647b9d9: Fluixi now provides `fromReact`, `toReact`, `fromVue`, `toVue`, and `useSignal` for using React or Vue components in Fluixi and vice versa.

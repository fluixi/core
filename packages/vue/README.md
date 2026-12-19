<p align="center">
  <img src="https://raw.githubusercontent.com/fluixi/assets/main/logos/128x128.png" alt="Fluixi" width="120" height="120" />
</p>

# @fluixi/vue

**Vue components inside Fluixi, Fluixi components inside Vue, server rendering included.**

[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](./LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
[![npm](https://img.shields.io/npm/v/@fluixi/vue?logo=npm)](https://www.npmjs.com/package/@fluixi/vue)

---

## Installation

```sh
pnpm add @fluixi/vue vue
```

Peers: `@fluixi/core`, `@fluixi/dom`, `@fluixi/reactive`, Vue 3.5 or later.

## A Vue component in a Fluixi app

```ts
// src/lib/guests.ts
import { fromVue } from '@fluixi/vue';
import Panel from '../vue/Panel.vue';

export const FxPanel = fromVue(Panel);
```

```tsx
// a Fluixi page
<FxPanel load:visible label={label()} onSave={(value) => saved.set(value)} />
```

Props go to the Vue component as props, and `onX` functions as listeners for the events it
emits (`emit('save')` calls `onSave`). Later changes update it in place. Fluixi children arrive
as its default slot. An error its own `onErrorCaptured` hooks let through reaches the nearest
Fluixi `ErrorBoundary`.

`FxPanel` takes the props `Panel`'s type declares, emits as `on` props. Plain `tsc` reads a
`.vue` file through a shim with no props, and `FxPanel` then accepts any: check with
`vue-tsc`, or import the component as `Panel as DefineComponent<PanelProps>`.

In a Fluixi file, a component imported from a `.vue` file also works as a tag with no wrapper:
the compiler adds the `fromVue`. `<Panel load:visible />` fetches its code when it scrolls into
view and then hydrates the server's markup. Used as a value, `Panel` stays the Vue component, and
renders through this package when it reaches Fluixi (`Dynamic`, a prop).

It renders in a `<fluixi-boundary>` element styled `display: contents`, so it takes no box of
its own.

Selectors that count elements (`>`, `+`, `:first-child`) see the boundary. Fluixi UI's
stylesheets look through it; in your own CSS, reach across it with a descendant selector.

## A Fluixi component in a Vue app

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { toVue, useSignal } from '@fluixi/vue';
import { Counter } from './fluixi/counter.js';
import { likes } from './fluixi/likes.js';

const FxCounter = toVue(Counter);
const count = ref(0);
const likeCount = useSignal(likes);
</script>

<template>
  <FxCounter :count="count" @increment="count++" />
  <p>Likes: {{ likeCount }}</p>
</template>
```

Everything passed reaches the Fluixi component as props, attributes and listeners alike
(`@increment` arrives as `props.onIncrement`), each a getter that updates on its own, with no
remount. A function stays the same function for the component's life and calls the latest one.
The default slot arrives in `props.children` as a node the component places.

No element is added by default: the component's nodes sit between two comments among their Vue
siblings, and Vue moves or removes them as one piece. Pass `{ container: 'boundary' }` to wrap
them in `<fluixi-boundary>` instead. The default slot renders in a
`<fluixi-boundary data-fx-slot>` where the component places `props.children`. In a server
render it goes out inside the component's markup; when the component hydrates, Vue renders it
again in place.

`useSignal(source)` reads a Fluixi signal or memo as a read-only Vue ref. Keep a signal shared
with Vue in its own module: a module that creates state at its top level is reloaded in full
instead of hot-updated.

## Server rendering and hydration

`fromVue` in a Fluixi page: the server sends the component's markup and the client hydrates it
with the page. With `load:` on the tag, its code is fetched when the strategy fires and it then
hydrates that markup.

`toVue` in a Vue server render: call `installServerRenderer()` once in that server entry.

```ts
import { installServerRenderer } from '@fluixi/dom/server';

installServerRenderer();
```

Without it the server sends no markup, warns once, and the component renders in the browser.
A Fluixi server render (`@fluixi/start`, `@fluixi/server`) installs it itself. A
server-rendered Fluixi component sits between an empty `<template>` and a comment, with no
element around it; `{ container: 'boundary' }` sends it in a `<fluixi-boundary>`. Its `hydrate`
option says when the browser takes the markup over:

| `hydrate` | When |
| --- | --- |
| `'load'` (default) | as soon as the page runs |
| `'idle'` | the browser is idle |
| `'visible'` | the component scrolls into view |

The props must give the same markup on the server and in the browser. These render in the
browser only, for now:

- a Vue component in a Fluixi page given Fluixi children;
- a Vue component in a page rendered with Fluixi's sync `renderToString`
  (`renderToStringAsync` waits for it).

## Build setup

In a `@fluixi/start` app:

```ts
// fluixi.config.ts
export default defineConfig({
  frameworks: { vue: true },
});
```

Start loads `@vitejs/plugin-vue` (install it). `plugin` passes options to it, or takes the
plugins you build yourself, `@vitejs/plugin-vue-jsx` included. Fluixi's compiler never sees
`.vue` files. TypeScript needs a declaration for them:

```ts
// src/vue/shims.d.ts
declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<object, object, unknown>;
  export default component;
}
```

In a Vite app, add `vue()` next to `fluixi()`.

## License

[MIT](./LICENSE) © Ibrahima Touré

# React and Vue

`@fluixi/react` and `@fluixi/vue` put React or Vue components in a Fluixi app and Fluixi
components in a React or Vue app. Both directions render on the server and hydrate.

| | In a Fluixi app | In a React or Vue app |
| --- | --- | --- |
| React | `fromReact(Card)` | `toReact(Counter)` |
| Vue | `fromVue(Panel)` | `toVue(Counter)` |
| Read a Fluixi signal | | `useSignal(signal)` |

## Setup in a Fluixi app

```sh
pnpm add @fluixi/react react react-dom
pnpm add -D @vitejs/plugin-react @types/react @types/react-dom
```

```ts
// fluixi.config.ts
export default defineConfig({
  frameworks: { react: 'src/react/**', vue: true },
});
```

Start loads React's and Vue's Vite plugins, React's for the files you name. Fluixi's compiler
leaves those files and `.vue` files alone, and React or Vue is resolved once for the whole app.
`create-fluixi --react --vue` writes all of this, with an example of each.

React files share the `.tsx` extension with Fluixi's, so each starts with a pragma for the type
checker:

```tsx
/** @jsxImportSource react */
import { useState } from 'react';

export function Card(props: { title: string; onLike?: (n: number) => void }) {
  const [n, setN] = useState(0);
  return (
    <button onClick={() => { setN(n + 1); props.onLike?.(n + 1); }}>
      {props.title}: {n}
    </button>
  );
}
```

To use another plugin, `@vitejs/plugin-react-swc` or the React Compiler's setup, pass it as
`plugin` and give it the same files as `include`:

```ts
frameworks: { react: { files: 'src/react/**', plugin: reactSwc({ include: ['src/react/**'] }) } },
```

Components from a package are the framework's too when you list the package:

```ts
frameworks: {
  react: { files: 'src/react/**', packages: ['@acme/react-ui'] },
  vue: { packages: ['@acme/vue-ui'] },
},
```

With only `packages`, React's plugin is not loaded: the packages are already built.

## React or Vue components in Fluixi pages

Wrap each component once, at module scope:

```ts
// src/lib/guests.ts
import { fromReact } from '@fluixi/react';
import { fromVue } from '@fluixi/vue';
import { Card } from '../react/card.js';
import Panel from '../vue/Panel.vue';

export const FxCard = fromReact(Card);
export const FxPanel = fromVue(Panel);
```

```tsx
export default function Home() {
  const likes = $signal(0);
  return (
    <section>
      <p>Likes: {likes()}</p>
      <FxCard load:visible title="Like" onLike={(n) => likes.set(n)} />
      <FxPanel label="Settings" />
    </section>
  );
}
```

- Props update the component in place. A function prop stays the same function and calls the
  latest one you passed. For Vue, `onSave` listens to `emit('save')`.
- Fluixi children arrive as React children or as Vue's default slot.
- An error the component does not handle reaches the nearest `ErrorBoundary`.
- The component sits in a `<fluixi-boundary>` styled `display: contents`.
- The wrapper takes the component's own props: `fromReact` reads them from the React type,
  `fromVue` from the Vue one, emits included as `on` props.

Plain `tsc` reads a `.vue` file through a shim that declares no props, so `FxPanel` then
accepts any props. Check the app with `vue-tsc`, which reads the real ones, or give the
component its type where you import it:

```ts
import type { DefineComponent } from 'vue';
import PanelComponent from '../vue/Panel.vue';
import type { PanelProps } from '../vue/panel.js';

export const FxPanel = fromVue(PanelComponent as DefineComponent<PanelProps>);
```

The server sends the component's markup, and the browser takes it over with the page. With
`load:` on the tag, as `FxCard` above, its code is fetched when the strategy fires and it then
hydrates that markup. Until then the markup is there to read, and the component has not run in
the browser.

### Without a wrapper

A component imported from a `.vue` file, from one of the `frameworks.react` files or from a listed
package can be used as a tag in a Fluixi file. The compiler wraps it in `fromVue` or `fromReact`:

```tsx
import Panel from '../vue/Panel.vue';

export default function Settings() {
  return (
    <section>
      <Panel label="Settings" onSave={(value) => save(value)} />
      <Panel load:visible label="History" />
    </section>
  );
}
```

- Without `load:`, the component hydrates with the page. With `load:`, its code is fetched when
  the strategy fires (`visible`, `idle`, `interaction`, `media`, `never`), and it then hydrates
  the markup the server sent.
- Only tags are wrapped. `Panel` used as a value stays the Vue component. Passed to `Dynamic` or
  through a prop, it still renders, through `@fluixi/vue`.
- Props are typed from the component, under `vue-tsc`, as with `fromVue`.
- A React component is wrapped when its import names one of the `frameworks.react` files (by a
  relative path, from the root, or through a workspace package) or a listed package. An import
  through an alias (`resolve.alias`, tsconfig `paths`) is not recognised: use a relative path or
  the package name.
- A React component imported from anywhere else fails in the browser with an error that names
  the fix. `@fluixi/ts-plugin` marks it in the editor and offers to wrap it with `fromReact`.

## Fluixi components in a React or Vue app

```tsx
import { toReact, useSignal } from '@fluixi/react';
import { Counter } from './fluixi/counter.js';
import { likes } from './fluixi/likes.js';

const FxCounter = toReact(Counter);

export function App() {
  const likeCount = useSignal(likes);
  return <FxCounter label={`Likes: ${likeCount}`} />;
}
```

Props reach the Fluixi component as getters, each updating on its own. No element is added: its
nodes sit among their React or Vue siblings, so lists, flex and grid see them as written. Pass
`{ container: 'boundary' }` to wrap them instead. Children you pass (React children, Vue's
default slot) render in a `<fluixi-boundary data-fx-slot>` that the component places where it
reads `props.children`. Keep a signal shared with React or Vue in its
own module, so hot reload can update the modules around it.

The two compilers need their files split:

```ts
// vite.config.ts in a React app
plugins: [fluixi({ include: ['src/fluixi/**'] }), react({ exclude: ['src/fluixi/**'] })];
```

Fluixi files there start with `/** @jsxImportSource @fluixi/jsx */`. A Vue app needs only
`fluixi()` beside `vue()`.

When React or Vue renders on the server, call `installServerRenderer()` from
`@fluixi/dom/server` once in its server entry. The wrapper's `hydrate` option says when the
browser takes the markup over:

| `hydrate` | When |
| --- | --- |
| `'load'` (default) | as soon as the page runs |
| `'idle'` | the browser is idle |
| `'visible'` | the component scrolls into view |

Vue gets its markup between an empty `<template>` and a comment, with no element around it. React sends
markup only inside an element, so there the component sits in a `<fluixi-boundary>` and keeps
it after hydration. Without the call the server warns once and the component renders in the
browser.

## Styling across frameworks

A `<fluixi-boundary>` is styled `display: contents`, so it takes no box and layout is
unchanged. It appears:

- around a React or Vue component in a Fluixi page;
- around a Fluixi component that React rendered on the server, or one given
  `{ container: 'boundary' }`;
- around children passed to a Fluixi component from React or Vue (`data-fx-slot`).

Selectors that count elements still see it: `>`, `+`, `~`, `:first-child` and `:nth-child`. So
does the empty `<template>` that marks where a Fluixi component starts among React or Vue
siblings. Fluixi UI's stylesheets are rewritten at build time to look through both. Your own
CSS is not: where a rule has to reach across, use a descendant selector (`.list li` rather than
`.list > li`).

## Limits

- A React or Vue component given Fluixi children renders in the browser only, for now. React
  children and a Vue default slot of a Fluixi component render on the server, inside its
  markup; when it hydrates, React or Vue renders them again in place.
- Under the sync `renderToString`, a React or Vue component renders in the browser:
  `renderToStringAsync`, which `@fluixi/start` uses, waits for it.
- The props must give the same markup on the server and in the browser: no random values or
  dates in them.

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
# React
pnpm add @fluixi/react react react-dom
pnpm add -D @vitejs/plugin-react @types/react @types/react-dom
# Vue
pnpm add @fluixi/vue vue
pnpm add -D @vitejs/plugin-vue
```

```ts
// fluixi.config.ts
export default defineConfig({
  frameworks: { react: true, vue: true },
});
```

Start loads React's and Vue's Vite plugins. React's files are the ones under `src/react/`; give a
glob (`react: 'app/react/**'`) or a list of them to put them elsewhere. Fluixi's compiler leaves
those files and `.vue` files alone, and React or Vue is resolved once for the whole app.
`create-fluixi --react --vue` writes all of this, with an example of each.

### The JSX line in React files

React files share the `.tsx` extension with Fluixi's. Vite compiles them as React, but TypeScript
reads one JSX setting per project, Fluixi's here, so each React file starts with a line for the
type checker:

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

You don't write it. `fluixi dev` adds it to every React file that sets no JSX source, when it starts
and whenever a file is added or changed, so components from `shadcn add`, a generator or a paste
type-check as React straight away. A file that sets its own (`@jsxImportSource @emotion/react`,
`@jsx`) is left as it is. For files written while the dev server was not running:

- the editor marks the file (`@fluixi/ts-plugin`, FX9202) and offers a quick fix that adds the line;
- `fluixi check` reports it, and `fluixi check --fix` adds it.

The build never writes to your files. Turn the dev server's part off with
`frameworks: { react: { jsxHeader: false } }`. On TypeScript 7's native compiler the editor loads
no plugins, so there `fluixi dev` and `fluixi check --fix` are what add the line.

### Another plugin

To use another plugin, `@vitejs/plugin-react-swc` or the React Compiler's setup, pass it as
`plugin` and give it the same files as `include`:

```ts
frameworks: { react: { files: 'src/react/**', plugin: reactSwc({ include: ['src/react/**'] }) } },
```

### Packages

Components from a package are the framework's too when you list the package:

```ts
frameworks: {
  react: { files: 'src/react/**', packages: ['@acme/react-ui'] },
  vue: { packages: ['@acme/vue-ui'] },
},
```

With only `packages` and no `src/react/` folder, React's plugin is not loaded: the packages are
already built. Listed packages are bundled into the server build, so a library that imports its
own CSS, as Vuetify does, needs no `ssrNoExternal` entry.

### App setup

A UI library usually wants a provider around the components (a theme, a query client) or a plugin
on the Vue app. Put it in a setup module, which start loads before any React or Vue component
renders, on the server and in the browser:

```tsx
// src/react.setup.tsx: placed around every React root
import { ThemeProvider } from '@mui/material/styles';
import type { ReactNode } from 'react';
import { theme } from './react/theme';

export default function Setup(props: { children?: ReactNode }) {
  return <ThemeProvider theme={theme}>{props.children}</ThemeProvider>;
}
```

```ts
// src/vue.setup.ts: run for every Vue app
import type { App } from 'vue';
import { createVuetify } from 'vuetify';

const vuetify = createVuetify({ ssr: import.meta.env.SSR });

export default function setup(app: App) {
  app.use(vuetify);
}
```

Start finds `src/react.setup.tsx` and `src/vue.setup.ts` (or `.ts`, `.js`, `.jsx`) by name. Name
another file with `setup: 'src/theme.tsx'`, or turn it off with `setup: false`. A component nested
in another one's React tree is part of the same root and is not wrapped again. Each root gets its
own `useId` prefix, the same on the server and in the browser, so two components on one page never
share an id. Without start, call `setupReactRoots(Setup)` from `@fluixi/react` or
`setupVueApps(setup)` from `@fluixi/vue` before anything renders.

## React or Vue components in Fluixi pages

A Vue component is an ordinary single-file component:

```vue
<!-- src/vue/Panel.vue -->
<script setup lang="ts">
defineProps<{ label: string }>();
const emit = defineEmits<{ save: [value: string] }>();
</script>

<template>
  <form @submit.prevent="emit('save', 'done')">
    <h2>{{ label }}</h2>
    <slot />
    <button>Save</button>
  </form>
</template>
```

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
- Fluixi children arrive as React children or as Vue's default slot. Children that are only text
  (`<Button>Save {count()}</Button>`) arrive as a string, render on the server and stay current.
- An error the component does not handle reaches the nearest `ErrorBoundary`.
- The component sits in a `<fluixi-boundary>` styled `display: contents`.
- The wrapper takes the component's own props: `fromReact` reads them from the React type,
  `fromVue` from the Vue one, emits included as `on` props.
- `v-model` is a prop and its event. Vue names the event `update:modelValue`, so the listener
  keeps the colon: `modelValue={text()} onUpdate:modelValue={(v) => text.set(v)}`. The same goes
  for a named model (`v-model:title` is `title` and `onUpdate:title`).
- Only the default slot is filled. For a component with named slots (`#header`), write a Vue
  component that fills them and use that one from Fluixi.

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

### Sharing state

A React or Vue component reads a Fluixi signal with `useSignal`, and writes it with `set`. Keep the
signal in its own module, so both sides import the same one:

```ts
// src/state/likes.ts
import { signal } from '@fluixi/core';
export const likes = signal(0);
```

```tsx
// src/react/likes-button.tsx
import { useSignal } from '@fluixi/react';
import { likes } from '../state/likes';

export function LikesButton() {
  const n = useSignal(likes);
  return <button onClick={() => likes.set(n + 1)}>Liked {n} times</button>;
}
```

A Fluixi page that reads `likes()` updates when the React button is clicked, and the button
updates when the page changes the signal. In Vue, `useSignal` from `@fluixi/vue` returns a
read-only ref.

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
  the markup the server sent. With `load:client` the server leaves it out entirely: see
  [Any other library](#any-other-library).
- Only tags are wrapped. `Panel` used as a value stays the Vue component. Passed to `Dynamic` or
  through a prop, it still renders, through `@fluixi/vue`.
- Props are typed from the component, under `vue-tsc`, as with `fromVue`. A Vue tag also takes
  what Vue passes through to the root element: DOM listeners (`onClick`, typed by event), `id`,
  `title`, `role`, `tabindex`, `hidden`, `lang`, `dir`, `aria-*` and `data-*`. A prop the component
  declares wins; other names are errors.
- A React component is wrapped when its import resolves to one of the `frameworks.react` files or
  into a listed package. Imports are resolved by Vite, so relative paths, aliases (`~/`,
  tsconfig `paths`, `resolve.alias`) and workspace packages all work.
- Only the compiler's Vite plugin wraps tags. With [the Babel plugin](/v1/en/compiler#using-babel-anyway),
  wrap them with `fromReact` or `fromVue`.
- A React component imported from anywhere else fails in the browser with an error that names
  the fix. `@fluixi/ts-plugin` marks it in the editor and offers to wrap it with `fromReact`.

## UI libraries

A library's components work as tags in a Fluixi page when its package is listed, or when they come
from your React or Vue files. Two rules keep them working:

- Leaf components can be used directly. A button, an input, a chip, a date picker: list the
  package and use the tag, with text children or none.
- Compose a library's parts in a React or Vue file. Parts that work together (`Dialog` with
  `DialogTrigger` and `DialogContent`, `Select` with `MenuItem`) read each other through React
  children, `cloneElement` or context. Written as separate tags in a Fluixi page, each becomes its
  own root and they no longer see each other. Write the dialog or the form in a React or Vue file
  and use that one component from Fluixi.

```tsx
// src/react/profile-dialog.tsx: the parts compose in React
import { Button } from '~/react/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '~/react/ui/dialog';

export function ProfileDialog(props: { name: string; onSave: (name: string) => void }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">Edit profile</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{props.name}</DialogTitle>
        <Button onClick={() => props.onSave(props.name)}>Save</Button>
      </DialogContent>
    </Dialog>
  );
}
```

```tsx
// src/routes/profile.tsx: one tag in the Fluixi page
import { ProfileDialog } from '../react/profile-dialog';

export default function Profile() {
  const name = $signal('Ada');
  return <ProfileDialog name={name()} onSave={(value) => name.set(value)} />;
}
```

### shadcn/ui

The shadcn CLI does not recognise a Fluixi app. `fluixi add shadcn` writes what `shadcn init`
would: `components.json` with its aliases on `~/react`, shadcn's theme in your stylesheet (dark
values on `[data-theme='dark']`) and `tw-animate-css`. It needs React on, Tailwind CSS v4 and a
`"~/*"` path in tsconfig, which `create-fluixi --react --tailwind` gives you:

```bash
npx fluixi add shadcn                  # or --css src/app.css, --no-install
npx shadcn@latest add button dialog    # lands in src/react/ui
```

The components are React files, and `fluixi dev` gives them their JSX line. A `<Button>` can be
used in a Fluixi page as it is; a dialog with its trigger and content goes in a React file.

### MUI

List the packages and put `ThemeProvider` (and any other provider) in `src/react.setup.tsx`, as
above. Emotion's styles are sent with the server markup and move to the head when the page
hydrates; no extra setup is needed for them.

```ts
frameworks: { react: { packages: ['@mui/material'] } },
```

### Vuetify

Vuetify needs its instance on every Vue app: `createVuetify` in `src/vue.setup.ts`, as above, with
`ssr: import.meta.env.SSR`. List `vuetify` so the server bundles it with its CSS:

```ts
frameworks: { vue: { packages: ['vuetify'] } },
```

### Any other library

The same steps apply to a library not listed here:

1. Install it and list its package under `frameworks.react.packages` or `frameworks.vue.packages`.
   The server build then bundles it with its CSS.
2. Put what it needs around the components in the setup module: a provider, a plugin, a query
   client. The setup module is loaded once per server process, so per-user state created at module
   level is shared by every request: create it inside the setup component instead. Each top-level
   root gets its own copy of the setup component.
3. Use its leaf components as tags, and compose the rest in a React or Vue file.
4. Check the page with JavaScript off. Some components send empty markup from the server and fill
   in when the browser takes over, as MUI's DataGrid does: that is the library's choice, and the
   page still works once it hydrates.

A library that reads `window` or `document` when it is imported fails during the server render,
and the whole page answers 500. The other `load:` strategies delay the browser side only: the
server still imports the module. Mark the tag `load:client` and the server build leaves the module
out; the browser loads it once the page has hydrated:

```tsx
import { ClientOnly } from '@fluixi/core';
import { PlacesMap } from '../react/places-map';

export default function Places() {
  return (
    <ClientOnly fallback={<p>Loading the map</p>}>
      <PlacesMap load:client />
    </ClientOnly>
  );
}
```

`ClientOnly` is only there for the placeholder: the server sends the fallback, and it stays until
the map renders. Every use of the component in the file needs `load:client`, since an import
without it brings the module back to the server. See
[Loading strategies](/v1/en/load-strategies#loadclient).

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

- A React or Vue component given Fluixi children with markup in them (`<Card><p>Hi</p></Card>`)
  renders in the browser only, for now. Text children render on the server. React children and a
  Vue default slot of a Fluixi component render on the server, inside its markup; when it
  hydrates, React or Vue renders them again in place.
- Under the sync `renderToString`, a React or Vue component renders in the browser:
  `renderToStringAsync`, which `@fluixi/start` uses, waits for it.
- The props must give the same markup on the server and in the browser: no random values or
  dates in them.

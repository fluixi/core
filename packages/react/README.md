<p align="center">
  <img src="https://raw.githubusercontent.com/fluixi/assets/main/logos/128x128.png" alt="Fluixi" width="120" height="120" />
</p>

# @fluixi/react

**React components inside Fluixi, Fluixi components inside React, server rendering included.**

[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](./LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
[![npm](https://img.shields.io/npm/v/@fluixi/react?logo=npm)](https://www.npmjs.com/package/@fluixi/react)

---

## Installation

```sh
pnpm add @fluixi/react react react-dom
```

Peers: `@fluixi/core`, `@fluixi/dom`, `@fluixi/reactive`, React 18 or 19.

## A React component in a Fluixi app

```tsx
// src/lib/guests.ts
import { fromReact } from '@fluixi/react';
import { Chart } from '../react/chart.js';

export const FxChart = fromReact(Chart);
```

```tsx
// a Fluixi page
<FxChart load:visible points={points()} onSelect={(id) => selected.set(id)} />
```

The component mounts once and gets later prop changes as React updates. A function prop stays
the same function for the component's life and calls the latest one you passed. Fluixi children
arrive as React children. An error the component does not catch reaches the nearest Fluixi
`ErrorBoundary`.

It renders in a `<fluixi-boundary>` element styled `display: contents`, so it takes no box of
its own.

Selectors that count elements (`>`, `+`, `:first-child`) see the boundary. Fluixi UI's
stylesheets look through it; in your own CSS, reach across it with a descendant selector.

In a `@fluixi/start` app, a component imported from the `frameworks.react` files, or from a
package listed in `frameworks.react.packages`, also works as a tag with no wrapper: the compiler
adds the `fromReact`, and `load:` on the tag says when its code is fetched.

```tsx
import { Chart } from '../react/chart.js';
<Chart load:visible points={points()} />
```

## A Fluixi component in a React app

```tsx
import { useState } from 'react';
import { toReact, useSignal } from '@fluixi/react';
import { Counter } from './fluixi/counter.js';
import { likes } from './fluixi/likes.js';

const FxCounter = toReact(Counter);

export function App() {
  const [count, setCount] = useState(0);
  const likeCount = useSignal(likes);
  return (
    <ul>
      <FxCounter count={count} onIncrement={() => setCount((c) => c + 1)} />
      <li>Likes: {likeCount}</li>
    </ul>
  );
}
```

Props reach the Fluixi component as getters, each updating on its own, with no remount. React
children arrive in `props.children` as a node the component places. By default no element is
added: the component's nodes sit among their React siblings, so `ul > li`, flex and grid see
them as written, and they stay in place when React reorders keyed siblings. Pass
`{ container: 'boundary' }` to wrap them in `<fluixi-boundary>` instead. React children render
in a `<fluixi-boundary data-fx-slot>` where the component places `props.children`.

`useSignal(source)` reads a Fluixi signal or memo in a React component and renders again when it
changes. Keep a signal shared with React in its own module: a module that creates state at its
top level is reloaded in full instead of hot-updated.

Wrap at module scope. A wrapper created during a render is a new component each time, so React
remounts it.

## Server rendering and hydration

`fromReact` in a Fluixi page: the server sends the component's markup and the client hydrates
it with the page. With `load:` on the tag, its code is fetched when the strategy fires and it
then hydrates that markup.

`toReact` in a React server render: call `installServerRenderer()` once in that server entry.

```ts
import { installServerRenderer } from '@fluixi/dom/server';

installServerRenderer();
```

Without it the server sends an empty boundary, warns once, and the component renders in the
browser. A Fluixi server render (`@fluixi/start`, `@fluixi/server`) installs it itself. The
server-rendered component sits in a `<fluixi-boundary>`, since React sends markup only inside an
element. Its `hydrate` option says when the browser takes the markup over:

| `hydrate` | When |
| --- | --- |
| `'load'` (default) | as soon as the page runs |
| `'idle'` | the browser is idle |
| `'visible'` | the component scrolls into view |

The props must give the same markup on the server and in the browser. These render in the
browser only, for now:

- a React component in a Fluixi page given Fluixi children;
- a React component in a page rendered with Fluixi's sync `renderToString`
  (`renderToStringAsync` waits for it).

## Build setup

React and Fluixi both compile JSX, so each needs to know its files.

In a `@fluixi/start` app:

```ts
// fluixi.config.ts
export default defineConfig({
  frameworks: { react: 'src/react/**' },
});
```

Start loads `@vitejs/plugin-react` (install it) for those files and keeps Fluixi's compiler off
them. `plugin` passes options to it, or takes another plugin, such as
`@vitejs/plugin-react-swc`, which you give the same files as `include`.

In a Vite app:

```ts
// vite.config.ts
plugins: [fluixi({ include: ['src/fluixi/**'] }), react({ exclude: ['src/fluixi/**'] })];
```

For the type checker, each file of the side the project's `jsxImportSource` does not cover starts
with its pragma. In a `@fluixi/start` app, `fluixi dev` adds `/** @jsxImportSource react */` to
React's files, and `fluixi check --fix` does it when the dev server is not running. In a React
app, start each Fluixi file with `/** @jsxImportSource @fluixi/jsx */`.

## License

[MIT](./LICENSE) © Ibrahima Touré

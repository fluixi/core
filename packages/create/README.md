<p align="center">
  <img src="https://raw.githubusercontent.com/fluixi/assets/main/logos/128x128.png" alt="Fluixi" width="120" height="120" />
</p>

# create-fluixi

**Scaffold a new Fluixi app: `npm create fluixi <dir>`.**

[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](./LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![npm](https://img.shields.io/npm/v/create-fluixi?logo=npm)

---

## ✨ Overview

Run via your package manager's `create` shortcut: no install needed:

```bash
npm create fluixi my-app
# or
pnpm create fluixi my-app
# or
yarn create fluixi my-app
```

npm keeps options for itself unless they follow `--`: `npm create fluixi@alpha -- my-app --spa`,
or `npm create fluixi@alpha -- --help` for the list. pnpm and Yarn pass them through.

It prompts for a project name, a **mode** and an **authoring format**, or takes them on the
command line:

```bash
create-fluixi my-app --ssr           # SSR app (@fluixi/start: file routing + SSR + hydration)
create-fluixi my-app --spa           # SPA (@fluixi/start with ssr: false, rendered in the browser)

create-fluixi my-app --spa --html    # same app, html`` templates instead of JSX
```

`--jsx` (default) or `--html` picks how you write components. The html`` variant is
JSX-free: plain `.ts` files, no `jsxImportSource`, and [`@fluixi/ts-plugin`](../ts-plugin)
wired up so the editor still understands the templates. Both compile to the same thing.

`--react` and `--vue` add components from those frameworks, in either mode and format: the
adapter and the Vite plugin as dependencies, the `frameworks` option in `fluixi.config.ts`, and
one example component of each on the home page. `--no-frameworks` skips the question. See
[`@fluixi/react`](../react) and [`@fluixi/vue`](../vue).

Then:

```bash
cd my-app
pnpm install
pnpm dev
```

## 🗂️ Templates

| Mode | Stack | Entry |
| --- | --- | --- |
| **SSR** | [`@fluixi/start`](../start) + [`@fluixi/cli`](../cli) | `src/entry-{server,client}`, `src/routes/`, `fluixi.config.ts` |
| **SPA** | [`@fluixi/start`](../start) + [`@fluixi/cli`](../cli), `ssr: false` | `src/entry-{server,client}`, `src/routes/`, `fluixi.config.ts` |

Each comes in a JSX and an html`` variant (`template-ssr`, `template-ssr-html`, and the same
two for SPA).

Both list `@fluixi/start` and every runtime package it shares with the app, on the `alpha`
dist-tag, and set `jsxImportSource: "@fluixi/jsx"`.

## 🧱 Scaffolding pieces

To add components, routes, or middleware **inside** an existing app, use `fluixi generate`
from [`@fluixi/cli`](../cli):

```bash
fluixi g component Button
fluixi g route about
```

## 📄 License

[MIT](./LICENSE) © [Fluixi](https://fluixi.dev)

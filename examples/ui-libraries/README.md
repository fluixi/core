# UI libraries in a Fluixi app

A `@fluixi/start` app whose pages are Fluixi and whose widgets come from React and Vue
component libraries, through `@fluixi/react` and `@fluixi/vue`.

| Page | Library | What it checks |
| --- | --- | --- |
| `/react` | Recharts | an SVG chart rendered on the server, redrawn when a Fluixi signal changes |
| `/react` | react-select | Emotion styles in the server markup; the value kept in Fluixi, set from either side |
| `/react` | Radix UI Dialog | a portal to the end of the body, focus trap, Escape; Fluixi children inside the portal |
| `/react` | Radix UI DropdownMenu | keyboard navigation in a portaled menu, the chosen item reported to Fluixi |
| `/vue` | Headless UI Listbox | a Vue `change` event received as `onChange` |
| `/vue` | vue-chartjs | a canvas chart updated from Fluixi props |
| `/vue` | Headless UI Dialog | a teleport to the body; Fluixi children inside a panel that stops clicks from reaching the document |

The setup is three parts:

- `fluixi.config.ts` names the React files (`frameworks: { react: 'src/react/**', vue: true }`).
  React components are `.tsx` like Fluixi ones, so each starts with `/** @jsxImportSource react */`.
- `src/react` and `src/vue` hold plain React and Vue components, written as each library documents.
- `src/lib/react.ts` and `src/lib/vue.ts` wrap them once with `fromReact` and `fromVue`. The
  charts carry `load:visible` and hydrate when they scroll into view; the controls hydrate with
  the page, so a click right after it appears works.

```bash
pnpm --filter @fluixi/example-ui-libraries dev     # http://localhost:3110
pnpm --filter @fluixi/example-ui-libraries build
pnpm --filter @fluixi/example-ui-libraries start
```

A boundary given children renders in the browser only, so the two dialogs appear after hydration.
They are closed when the page loads, so nothing on screen changes.

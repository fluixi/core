---
"@fluixi/dom": minor
"@fluixi/vue": minor
---

The new `registerComponentAdapter` lets `createComponent` render a component object of another framework through the registered adapter, and `@fluixi/vue` registers one on load so a Vue component passed to Dynamic or via a prop renders, while in development a Vue component without an adapter throws an error naming `@fluixi/vue`.

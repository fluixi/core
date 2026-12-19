---
"@fluixi/compiler": minor
"@fluixi/start": minor
"@fluixi/jsx": minor
"@fluixi/ts-plugin": minor
---

React components from `frameworks.react` files or its packages can now be used directly as tags in Fluixi files, with the compiler automatically wrapping them, `load:` on them working, JSX types accepting their props, and the TypeScript plugin offering a quick-fix to wrap unwrapped React tags. `frameworks.vue.packages` does the same for Vue packages, and tags in `html` templates are wrapped like JSX.

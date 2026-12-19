---
"@fluixi/start": minor
---

Packages listed in `frameworks.react.packages` or `frameworks.vue.packages` are now bundled for the server, so libraries that import their own CSS render on the server without `ssrNoExternal`.

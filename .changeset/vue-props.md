---
"@fluixi/vue": minor
---

`fromVue` now reads its props from the Vue component type, with the component's emits as `on` props. Remove the type argument: `fromVue(c)` instead of `fromVue<Props>(c)`. Plain `tsc` reads a `.vue` file through a shim that declares no props; check with `vue-tsc`, or import the component as `DefineComponent<Props>`.

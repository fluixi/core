---
"@fluixi/core": minor
"@fluixi/react": minor
"@fluixi/vue": minor
---

`fromReact` and `fromVue` no longer accept a `hydrate` option; a guest hydrates with the page and you can defer it by adding `load:visible` or `load:idle` on its tag. `toReact` and `toVue` keep their `hydrate` option.

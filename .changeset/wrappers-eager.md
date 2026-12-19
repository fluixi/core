---
"@fluixi/core": minor
"@fluixi/react": minor
"@fluixi/vue": minor
---

`fromReact`, `fromVue`, `toReact` and `toVue` now hydrate as soon as the page runs by default, and you can pass `hydrate: 'idle'` to retain the previous idle-time behavior.

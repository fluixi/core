---
"@fluixi/compiler": minor
"@fluixi/core": minor
---

A component imported from a `.vue` file now works directly as a tag in a Fluixi file, with the compiler adding `fromVue`. With `load:`, its code is fetched when the strategy fires and it hydrates the server markup, while other references remain the Vue component. `deferred()` gains `adapt`, and renders an object export through `createComponent`.

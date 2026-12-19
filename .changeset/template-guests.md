---
"@fluixi/compiler": patch
"@fluixi/vue": patch
---

Vue components imported from `.vue` files and used as tags in `html` templates now render and hydrate, with the compiler inserting the `@fluixi/vue` import that registers the adapter; the package no longer declares itself free of side effects.

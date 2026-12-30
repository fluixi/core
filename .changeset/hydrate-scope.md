---
"@fluixi/dom": patch
"@fluixi/react": patch
"@fluixi/vue": patch
---

**Breaking:** `hydrate()` no longer takes `{ scope: true }`. Call `scopeEvents(el)` from `@fluixi/dom` after `hydrate(code, el)`, and call the function it returns on dispose.

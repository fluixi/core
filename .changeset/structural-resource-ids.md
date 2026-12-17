---
"@fluixi/dom": patch
---

Resource transport ids are now scoped to the component's hydration key as `createUniqueId`, with islands keeping their per-namespace count and renders without keys keeping the count.

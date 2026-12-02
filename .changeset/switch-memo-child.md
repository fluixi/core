---
"@fluixi/dom": patch
---

`<Match>` now preserves server-rendered content for dynamic children such as a `load:` component during hydration, and `Switch` no longer rebuilds a branch when that content changes.

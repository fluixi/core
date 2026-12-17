---
"@fluixi/dom": patch
"@fluixi/core": patch
---

A streamed boundary whose request fails now sends no part, logs the error, and the browser renders it while the client drops unresolved boundaries during hydration.

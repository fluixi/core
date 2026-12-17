---
"@fluixi/core": patch
"@fluixi/dom": patch
"@fluixi/start": patch
---

The client now loads lazy components that were rendered on the server before hydration, using JSON metadata and module names for each `() => import()` call.

---
"@fluixi/reactive": patch
"@fluixi/dom": patch
"@fluixi/core": patch
---

The runtime is roughly 0.5 KB smaller (gzip) in every app, and apps that never hydrate no longer include the hydration steps of `insert`.

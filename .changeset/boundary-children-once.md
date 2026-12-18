---
"@fluixi/core": patch
---

`fromReact` and `fromVue` now read Fluixi children through `readChildren`, so an `ErrorBoundary` among them no longer rebuilds in a loop when a guest inside it fails.

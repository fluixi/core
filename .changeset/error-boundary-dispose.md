---
"@fluixi/reactive": patch
"@fluixi/dom": patch
---

ErrorBoundary now disposes the children its fallback replaces and runs their cleanups, and an effect's run no longer causes an enclosing memo to depend on it.

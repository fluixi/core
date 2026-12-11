---
"@fluixi/core": patch
"@fluixi/start": patch
---

A route may export `routePreload({ params, location })` and a link calls it on pointer or focus to warm the cache entries that `routeData` reads.

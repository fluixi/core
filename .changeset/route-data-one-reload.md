---
"@fluixi/core": patch
---

Several names revalidated together now trigger a single route data load. `useRouteData` readers run, and `routeDeps` reload, only when their values change. The reload starts just after `revalidate()` returns, no longer during the call.

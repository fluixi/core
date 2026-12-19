---
"@fluixi/compiler": patch
---

`Link`, `Outlet`, `Router`, and `Redirect` now resolve from the router even when a catch-all resolve pattern is used, so they load without an explicit import.

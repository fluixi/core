---
"@fluixi/core": patch
---

An app started by `startClient` now has a reactive owner in production builds, preventing `inject()` errors and blank pages.

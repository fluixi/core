---
"@fluixi/reactive": patch
"@fluixi/core": patch
---

`cachedResource` now discards a previous answer if it is dropped during its own refetch, and fetches again.

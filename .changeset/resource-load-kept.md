---
"@fluixi/reactive": patch
---

`createResource` now keeps a load in flight when the source runs again with the same key or when a signal read inside the fetcher changes, instead of staying pending indefinitely.

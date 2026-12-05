---
"@fluixi/reactive": minor
"@fluixi/core": minor
---

`cachedResource` now refetches when its entry is dropped by `revalidate`, `clearCachedResources` or another handle's `invalidate()`, preserving its current value on screen. `ResourceCache` has an optional `onDrop` and `createDropListeners` assists custom caches, with `storageCache` providing this feature.

---
"@fluixi/dom": patch
---

The reactive `classList` now removes a class when its key leaves the map and only updates classes whose state changed. Creating elements from templates is about 14% faster on 1,000 rows, and the runtime is slightly smaller.

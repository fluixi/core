---
"@fluixi/core": patch
---

`persisted()` now starts from its fallback when the stored text cannot be read instead of throwing, while other storage errors continue to throw.

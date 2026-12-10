---
"@fluixi/reactive": patch
"@fluixi/core": patch
---

`query` and `cache()` now accept a `gcTime` option that removes entries that haven't been read after the specified time (default 5 minutes) but never before their TTL, with `Infinity` disabling removal.

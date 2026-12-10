---
"@fluixi/reactive": patch
---

`query` now refetches when the tab becomes visible or the network returns if its value is past its ttl or its fetch failed; setting `refreshOn` to [] disables this.

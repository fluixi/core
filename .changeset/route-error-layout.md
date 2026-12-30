---
"@fluixi/core": patch
"@fluixi/dom": patch
"@fluixi/head": patch
---

The router's error view now occupies the page's spot while preserving the layout, and hydration no longer reuses a hand-built server element for a compiled template, with `seo()` sources that throw being logged and skipped.

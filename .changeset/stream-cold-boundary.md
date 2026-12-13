---
"@fluixi/reactive": patch
"@fluixi/dom": patch
"@fluixi/start": patch
---

The first request after server start now streams the page, with resources recording their Suspense boundaries at creation. Prerendered pages are rendered whole.

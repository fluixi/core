---
"@fluixi/server": minor
"@fluixi/dom": minor
"@fluixi/core": minor
"@fluixi/reactive": minor
---

A server render can now go out in parts (`renderToStreamParts`, `renderRequestStream`, and `renderToBodyStream` for a request a host marked with `markStreamed`), the shell to wait for work outside each Suspense boundary and send fallbacks followed by content, data, and stylesheets as they resolve, with critical resources and route data included in the first part, while the client merges the parts' data blocks. A boundary past the timeout stays on its fallback, and the browser loads its data.

---
"@fluixi/start": minor
---

An app's server entry can export `stylesheets(request)`, returning the import names of on-demand stylesheets the page needs, and start puts their built files in the head before the body renders, including streamed pages and the single-page shell a start server sends (in dev, rendered and streamed pages only). Builds also tell `@fluixi/core` where these stylesheets are, so createTheme's before-paint script can link them on prerendered pages and single-page shells. A hook that throws is logged, and the page goes out without them.

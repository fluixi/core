---
"@fluixi/react": minor
---

`toReact` components now render their React children on the server, keep the server-generated HTML in place until hydration, and require the server HTML to be passed through `spliceServerHtml` or `serverHtmlSpliceStream` (with `createServerHtmlSplicer` for chunked writers).

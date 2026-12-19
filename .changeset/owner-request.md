---
"@fluixi/dom": patch
---

The server render now finds the request from the render's owner, so code after an await retains request context and concurrent renders stay separate.

---
"@fluixi/dom": patch
"@fluixi/core": patch
---

Server-rendered apps now create rows in the browser about 15% faster in script time because the browser no longer adds most `<!--fx-->` marker comments. Tests comparing `innerHTML` may need an update.

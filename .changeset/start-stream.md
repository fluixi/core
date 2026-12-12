---
"@fluixi/start": minor
---

The fluixi.config now accepts a new `stream` option (true or `{ timeout }`) to send server-rendered pages in parts, the shell's head now includes the title, status and known stylesheets with the mount element closing after the shell and lazy stylesheets linked per part, and every inline script the stream writes carries the Content Security Policy nonce middleware puts on `locals.nonce`.

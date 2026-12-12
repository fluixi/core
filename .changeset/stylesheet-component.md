---
"@fluixi/core": minor
---

New `Stylesheet` component shows its content once a stylesheet loaded on demand applies: it waits on the server so the stylesheet is linked in the head, shows the content at once while hydrating, and shows the fallback in the browser until the stylesheet loads, without blocking content if the stylesheet fails to load.

---
"@fluixi/core": patch
"@fluixi/start": patch
---

`startClient` now hydrates a file-routed server page when the entry provides no routes, the generated routes module registers its list, and a development warning is shown if a server page is rendered again instead of being hydrated.

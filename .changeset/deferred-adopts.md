---
"@fluixi/core": patch
---

A load: component whose code arrives after the page hydrated now takes over the server nodes it kept instead of rendering new ones, preserving focus, scroll and form state, and a React or Vue guest inside hydrates instead of mounting again.

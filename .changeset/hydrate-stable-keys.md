---
"@fluixi/dom": patch
---

Server elements are now adopted as the server sent them, preventing a rebuild on load of the footer and of pages with `routeData`, and the loss of a list built from a resource.

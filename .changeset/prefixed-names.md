---
"@fluixi/dom": patch
---

Prefixed props such as `android:systemIcon="x"` are now set as attributes on custom elements (and `aria-*`/`data-*` on `<Dynamic>`), unless the element already defines a property with that name.

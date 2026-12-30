---
"@fluixi/reactive": patch
"@fluixi/core": patch
---

A document without a window now counts as a page: queries share one cache, retry, and collect unread entries, Redirect navigates, useRouter outside a Router throws, and a window without `addEventListener` no longer throws at import.

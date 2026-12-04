---
"@fluixi/core": minor
"@fluixi/auth": minor
"@fluixi/storage": minor
"@fluixi/reactive": minor
---

Helpers now come from `@utilsbi/object`, `@utilsbi/equal` and `@utilsbi/cookie` instead of `@fluixi/utils`. The `@fluixi/core/utils` entry is removed. In `@fluixi/auth`, `isValidCookieName` is renamed to `isCookieName` while `serializeCookie` and `deleteCookie` continue to add the server defaults.

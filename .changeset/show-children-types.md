---
"@fluixi/dom": minor
"@fluixi/core": minor
---

`Show` and `Match` now type-check child functions and the `when` value, causing incorrect calls like `(done) => done().guest` to be a type error instead of a runtime error, while still accepting children passed via props. `ShowProps` now takes one type parameter.

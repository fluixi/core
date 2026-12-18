---
"@fluixi/vue": patch
"@fluixi/core": patch
---

`toVue` server render now sends the Fluixi markup among the Vue siblings, opened by `<template data-fx>` and closed by a comment without a `<fluixi-boundary>`, and `whenTriggered` now accepts a list of nodes.

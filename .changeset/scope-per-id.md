---
"@fluixi/compiler": patch
---

A JSX child component with its own `<style scoped>` now also gets the scoped rules of the parent for a class the parent passes; before, only its own rules applied. The scope attribute is now `data-fx-s-<id>` instead of `data-fx-s="<id>"`: update any selector of yours that uses it.

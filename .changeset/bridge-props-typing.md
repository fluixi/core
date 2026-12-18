---
"@fluixi/react": patch
"@fluixi/vue": patch
---

`toReact` and `toVue` now accept generic Fluixi components such as `SelectItem` and `Table`, reading props from the component type, and `toReact` now treats React elements as children when the Fluixi component defines children as `ComponentChild`.

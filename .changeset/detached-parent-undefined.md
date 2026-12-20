---
"@fluixi/dom": patch
---

Lists now render under DOM implementations that report a detached node's `parentNode` as undefined, such as undom-ng used by DOMiNATIVE for NativeScript, preventing a TypeError when adding the first `For` item.

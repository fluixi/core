---
"@fluixi/reactive": patch
---

`queryPages` loadMore now retries like the query and stops when the key changes or the list unmounts, and if a key reappears after its entry was removed it starts from page one.

---
'@clack/ui': minor
---

Add the `:hover` pseudo-class. Elements now hold a set of user agent states shaped like `CustomStateSet`, and `:focus` and `:hover` both match against it. Native pointer events set `hover` on the element under the pointer and its ancestors, and removing a node clears it.

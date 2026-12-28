---
"@clack/ui": patch
---

Fixes form control and `kbd` colors that went illegible on some terminal themes: text on the UA accent and the focus fill use the terminal's own background and text colors once it reports them, and disabled controls and keycaps fade with translucent layers instead of palette grays

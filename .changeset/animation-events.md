---
'@clack/ui': minor
---

Fires CSS animation and transition events: `animationstart`, `animationiteration`, `animationend` and `animationcancel`, and `transitionrun`, `transitionstart`, `transitionend` and `transitioncancel`, as `AnimationEvent` and `TransitionEvent` with `elapsedTime` and `pseudoElement`. They bubble, and elements, documents and windows have their `on…` handlers.

Each frame now moves animations to the frame's time and sends their events before it runs the frame's `requestAnimationFrame` callbacks, as browsers do, so a callback reads the styles of the time it is given. Updates `@bomb.sh/css` to 0.5.0, which also brings `@starting-style` and animations and transitions on `::before`, `::after`, `::placeholder`, `::checkmark` and `::picker-icon`.

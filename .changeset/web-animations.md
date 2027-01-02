---
'@clack/ui': minor
---

Adds the Web Animations API, run by `@bomb.sh/css`: `element.animate()`, `element.getAnimations()`, `document.getAnimations()` and `document.timeline`, with `Animation`, `KeyframeEffect`, `AnimationEffect`, `DocumentTimeline`, `AnimationTimeline` and `AnimationPlaybackEvent`. CSS animations and transitions show up as `CSSAnimation` and `CSSTransition`, which scripts can pause, seek, reverse and cancel. Animations have `ready` and `finished` promises, `cancel`, `finish` and `remove` events, `commitStyles()` and `persist()`, and effects keep the keyframes a script gave them for `getKeyframes()`.

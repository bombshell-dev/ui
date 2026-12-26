---
"@clack/ui": patch
---

Keeps `fps()` pacing from halving the frame rate while program code blocks the event loop: a frame whose boundary passed while the loop was busy is now delivered at once instead of waiting for the next boundary. `FrameClock.next()` takes an optional `{ requestedAt }`, the time the frame was first asked for

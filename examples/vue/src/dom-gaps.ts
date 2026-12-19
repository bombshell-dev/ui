// SPIKE: runtime-dom's `mount()` checks `container instanceof SVGElement`, an interface @clack/ui
// does not have.
(globalThis as { SVGElement?: unknown }).SVGElement ??= class SVGElement {};

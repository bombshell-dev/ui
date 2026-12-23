export interface EventListener {
	(this: EventTarget, event: Event): void;
}

export interface EventOptions {
	bubbles?: boolean;
	cancelable?: boolean;
	composed?: boolean;
}

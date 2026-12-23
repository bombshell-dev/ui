import type { Element } from '../dom.ts';

export class FocusEvent extends Event {
	override readonly type: 'focus' | 'focusin' | 'focusout' | 'blur';
	readonly relatedTarget: Element | null;

	constructor(
		type: 'focus' | 'focusin' | 'focusout' | 'blur',
		options: { relatedTarget?: Element | null } = {},
	) {
		super(type, {
			bubbles: type === 'focusin' || type === 'focusout',
			cancelable: false,
		});
		this.type = type;
		this.relatedTarget = options.relatedTarget ?? null;
	}
}

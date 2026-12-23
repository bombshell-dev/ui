import { HTMLElement } from '../../dom.ts';
import { childTextContent, setTextContent } from '../../dom/text-content.ts';

export class HTMLTitleElement extends HTMLElement {
	get text(): string {
		return childTextContent(this);
	}

	set text(value: string) {
		setTextContent(this, `${value}`);
	}
}

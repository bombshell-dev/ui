import { Namespace, parse, type Element as SourceElement, type ParentNode } from '@bomb.sh/html';

class UnsupportedFixtureError extends Error {}

/** Materialize the parsed document through the consumer's DOM. Scripts remain inert. */
export function populateDocument(subject: unknown, html: string): void {
	const document = subject as Document;
	// Scripting is on, as in the browsers WPT targets: `noscript` content is text.
	const parsed = parse(html, { scripting: true });
	while (document.firstChild) {
		document.removeChild(document.firstChild);
	}
	const pending: { source: ParentNode; target: Node }[] = [{ source: parsed, target: document }];
	while (pending.length > 0) {
		const { source, target } = pending.pop()!;
		for (const child of source.children) {
			switch (child.type) {
				case 'text':
					target.appendChild(document.createTextNode(child.data));
					break;
				case 'comment':
					target.appendChild(document.createComment(child.data));
					break;
				case 'doctype':
					target.appendChild(
						document.implementation.createDocumentType(child.name, child.publicId, child.systemId),
					);
					break;
				case 'processing-instruction':
					target.appendChild(document.createProcessingInstruction(child.target, child.data));
					break;
				case 'element': {
					if (child.namespace === Namespace.HTML && child.name === 'frameset') {
						throw new UnsupportedFixtureError('Frameset fixtures are not supported');
					}
					if (child.content) {
						throw new UnsupportedFixtureError('Template fixtures are not supported');
					}
					const element =
						child.namespace === Namespace.HTML
							? document.createElement(child.name)
							: document.createElementNS(child.namespace, child.name);
					copyAttributes(child, element);
					target.appendChild(element);
					pending.push({ source: child, target: element });
					break;
				}
			}
		}
	}
}

function copyAttributes(source: SourceElement, target: Element): void {
	for (const attribute of source.attributes) {
		if (attribute.namespace) {
			target.setAttributeNS(attribute.namespace, attribute.name, attribute.value);
		} else {
			target.setAttribute(attribute.name, attribute.value);
		}
	}
}

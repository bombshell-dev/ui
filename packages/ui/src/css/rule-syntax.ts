import { tokenize, type Token } from '@bomb.sh/css';

/**
 * A rule as CSS Syntax reads it, before CSSOM gives it meaning: where it sits in the source, its prelude, and
 * its block's contents, if it has a block. https://drafts.csswg.org/css-syntax/#parsing
 */
export interface RawRule {
	/** The at-rule's name, lowercased and without its `@`, or null for a qualified rule. */
	name: string | null;
	/** The whole rule's source. */
	source: string;
	/** The prelude's source, trimmed. */
	prelude: string;
	/** The source between the block's braces, or null for a statement at-rule such as `@import`. */
	block: string | null;
}

/** What a declaration block holds: runs of declarations and nested rules, in order. */
export type BlockItem = { declarations: string } | { rule: RawRule };

const OPENERS: Partial<Record<Token['type'], Token['type']>> = {
	'{': '}',
	'[': ']',
	'(': ')',
	function: ')',
};

/** Reads a source's tokens, tracking the blocks that nest inside one another. */
class Reader {
	readonly css: string;
	readonly tokens: Token[];

	constructor(css: string) {
		this.css = css;
		this.tokens = tokenize(css);
	}

	/** Where the source of the token at `index` starts, or the source's end past the last token. */
	startOf(index: number): number {
		return this.tokens[index]?.start ?? this.css.length;
	}

	/** Where the source of the token at `index` ends; a missing closer ends at the source's end. */
	endOf(index: number): number {
		return this.tokens[index]?.end ?? this.css.length;
	}

	/** The index of the token that closes the block opened at `open`, or `end` if the block runs out first. */
	closerOf(open: number, end: number): number {
		const closer = OPENERS[this.tokens[open]!.type];
		for (let index = open + 1; index < end; index++) {
			const type = this.tokens[index]!.type;
			if (type === closer) {
				return index;
			}
			if (OPENERS[type] !== undefined) {
				index = this.closerOf(index, end);
			}
		}
		return end;
	}

	/**
	 * The index of the first token in `[from, end)` whose type is in `stops`, outside any block, or `end`.
	 * https://drafts.csswg.org/css-syntax/#consume-component-value
	 */
	find(from: number, { end, stops }: { end: number; stops: readonly Token['type'][] }): number {
		for (let index = from; index < end; index++) {
			const type = this.tokens[index]!.type;
			if (stops.includes(type)) {
				return index;
			}
			if (OPENERS[type] !== undefined) {
				index = this.closerOf(index, end);
			}
		}
		return end;
	}

	slice(from: number, to: number): string {
		return this.css.slice(
			this.startOf(from),
			to >= this.tokens.length ? this.css.length : this.startOf(to),
		);
	}

	/** Reads the rule starting at `start`, ending at the latest at `end`, and the index after it. */
	rule(start: number, end: number): { rule: RawRule | null; next: number } {
		const first = this.tokens[start]!;
		const name = first.type === 'at-keyword' ? first.value.toLowerCase() : null;
		const preludeStart = name === null ? start : start + 1;
		const stop = this.find(preludeStart, {
			end,
			stops: name === null ? ['{'] : ['{', 'semicolon'],
		});
		const prelude = this.slice(preludeStart, stop).trim();
		if (stop >= end) {
			// A qualified rule needs a block; an at-rule may end with its source.
			const rule =
				name === null
					? null
					: {
							name,
							prelude,
							block: null,
							source: this.css.slice(first.start, this.endOf(end - 1)),
						};
			return { rule, next: end };
		}
		if (this.tokens[stop]!.type === 'semicolon') {
			const source = this.css.slice(first.start, this.endOf(stop));
			return { rule: { name, prelude, block: null, source }, next: stop + 1 };
		}
		const close = this.closerOf(stop, end);
		const block = this.css.slice(
			this.endOf(stop),
			close < end ? this.startOf(close) : this.endOf(end - 1),
		);
		const source = this.css.slice(
			first.start,
			close < end ? this.endOf(close) : this.endOf(end - 1),
		);
		return { rule: { name, prelude, block, source }, next: close + 1 };
	}
}

/**
 * The rules of a style sheet, or of a grouping rule's block at the top level.
 * https://drafts.csswg.org/css-syntax/#consume-stylesheet-contents
 */
export function parseRuleList(css: string): RawRule[] {
	const reader = new Reader(css);
	const rules: RawRule[] = [];
	const end = reader.tokens.length;
	for (let index = 0; index < end;) {
		const type = reader.tokens[index]!.type;
		if (
			type === 'whitespace' ||
			type === 'CDO' ||
			type === 'CDC' ||
			type === 'semicolon' ||
			type === '}'
		) {
			index++;
			continue;
		}
		const { rule, next } = reader.rule(index, end);
		if (rule) {
			rules.push(rule);
		}
		index = next;
	}
	return rules;
}

/**
 * The declarations and nested rules of a style rule's block, or of a grouping rule nested in one.
 * https://drafts.csswg.org/css-syntax/#consume-block-contents
 */
export function parseBlockContents(css: string): BlockItem[] {
	const reader = new Reader(css);
	const items: BlockItem[] = [];
	const end = reader.tokens.length;
	let declarations: string[] = [];
	const flush = (): void => {
		if (declarations.length > 0) {
			items.push({ declarations: declarations.join(' ') });
			declarations = [];
		}
	};
	for (let index = 0; index < end;) {
		const type = reader.tokens[index]!.type;
		if (type === 'whitespace' || type === 'semicolon') {
			index++;
			continue;
		}
		const stop =
			type === 'at-keyword' ? index : reader.find(index, { end, stops: ['semicolon', '{'] });
		if (type !== 'at-keyword' && (stop >= end || reader.tokens[stop]!.type === 'semicolon')) {
			declarations.push(`${reader.slice(index, stop).trim()};`);
			index = stop + 1;
			continue;
		}
		const { rule, next } = reader.rule(index, end);
		if (rule) {
			flush();
			items.push({ rule });
		}
		index = next;
	}
	flush();
	return items;
}

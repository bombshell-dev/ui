/* oxlint-disable bombshell-dev/max-params -- WebIDL signatures take a rule and an index. */
import { SelectorError, StyleDocument } from '@bomb.sh/css';
import { HTML_NS } from '../dom/namespaces.ts';
import { liveList } from './live-list.ts';
import { parseBlockContents, parseRuleList, type RawRule } from './rule-syntax.ts';
import { parseStyleAttributeInto, StyleDeclaration } from './style.ts';
import type { CSSStyleSheet, MediaList } from './style-sheet.ts';

/**
 * What a rule list belongs to: a sheet, or a rule whose block holds rules. It is told when any rule in it changes,
 * so that the sheet's cascade reads the rules again.
 */
interface ListOwner {
	readonly sheet: CSSStyleSheet | null;
	rule: CSSRule | null;
	changed(): void;
}

/**
 * Where a rule was read: at a sheet's top level, in a grouping rule's block outside any style rule, in a style
 * rule's block, or in a `@keyframes` block.
 */
type Context = 'top' | 'group' | 'nested' | 'keyframes';

/** The name a run of nested declarations goes by as it's read, which no at-rule can have: CSS replaces NUL. */
const NESTED_DECLARATIONS = '\u0000declarations';

/** The text each rule was read from, until a change to it means it has to be serialized instead. */
const sources = new WeakMap<CSSRule, string>();
/** The list each rule is in, while it's in one. */
const containers = new WeakMap<CSSRule, RuleContainer>();

/** The text the cascade compiles for `rule`: its source, or its serialization once it has changed. */
export function cascadeTextOf(rule: CSSRule): string {
	return sources.get(rule) ?? serializeRule(rule, cascadeTextOf);
}

/** Marks `rule` and the rules and sheet it's in as changed. */
function ruleChanged(rule: CSSRule): void {
	sources.delete(rule);
	containers.get(rule)?.owner.changed();
}

/** Each rule type's serialization, given how to serialize the rules inside it. */
function serializeRule(rule: CSSRule, child: (rule: CSSRule) => string): string {
	const serialize = serializers.get(rule.constructor) as Serializer<CSSRule> | undefined;
	return serialize?.(rule, child) ?? sources.get(rule) ?? '';
}

type Serializer<Rule> = (rule: Rule, child: (rule: CSSRule) => string) => string;
const serializers = new Map<unknown, Serializer<never>>();

/** `head { children }`, with each child on a line of its own, as browsers serialize grouping rules. */
function serializeBlock(head: string, children: readonly string[]): string {
	return `${head} {${children.map((text) => `\n  ${text.replaceAll('\n', '\n  ')}`).join('')}\n}`;
}

/** https://drafts.csswg.org/cssom/#the-cssrule-interface */
export class CSSRule {
	static readonly STYLE_RULE = 1;
	static readonly CHARSET_RULE = 2;
	static readonly IMPORT_RULE = 3;
	static readonly MEDIA_RULE = 4;
	static readonly FONT_FACE_RULE = 5;
	static readonly PAGE_RULE = 6;
	static readonly KEYFRAMES_RULE = 7;
	static readonly KEYFRAME_RULE = 8;
	static readonly MARGIN_RULE = 9;
	static readonly NAMESPACE_RULE = 10;
	static readonly COUNTER_STYLE_RULE = 11;
	static readonly SUPPORTS_RULE = 12;
	static readonly FONT_FEATURE_VALUES_RULE = 14;

	/** @internal */
	constructor(source: string | null) {
		if (source !== null) {
			sources.set(this, source);
		}
	}

	/** The rule's type constant; 0 for the rule types CSSOM gave no number. */
	get type(): number {
		return 0;
	}

	get cssText(): string {
		return serializeRule(this, (rule) => rule.cssText);
	}

	/** Does nothing, as CSSOM says. */
	set cssText(_: string) {}

	get parentRule(): CSSRule | null {
		return containers.get(this)?.owner.rule ?? null;
	}

	get parentStyleSheet(): CSSStyleSheet | null {
		const owner = containers.get(this)?.owner;
		return owner?.rule ? owner.rule.parentStyleSheet : (owner?.sheet ?? null);
	}
}

for (const [name, value] of Object.entries(CSSRule)) {
	Object.defineProperty(CSSRule.prototype, name, { value, enumerable: true });
}

/** https://drafts.csswg.org/cssom/#the-cssrulelist-interface */
export class CSSRuleList implements Iterable<CSSRule> {
	readonly [index: number]: CSSRule;

	/** @internal */
	constructor(rules: () => readonly CSSRule[]) {
		const list = liveList(this, rules);
		ruleSources.set(list, rules);
		return list;
	}

	get length(): number {
		return ruleSources.get(this)!().length;
	}

	item(index: number): CSSRule | null {
		return ruleSources.get(this)!()[index >>> 0] ?? null;
	}

	*[Symbol.iterator](): IterableIterator<CSSRule> {
		yield* ruleSources.get(this)!();
	}
}

const ruleSources = new WeakMap<CSSRuleList, () => readonly CSSRule[]>();

/**
 * The rules of a sheet or of a rule's block, and the steps that change them.
 * https://drafts.csswg.org/cssom/#insert-a-css-rule
 */
export class RuleContainer {
	readonly rules: CSSRule[] = [];
	readonly list = new CSSRuleList(() => this.rules);
	readonly owner: ListOwner;
	readonly #context: Context;
	/** Set for a constructed sheet, whose rules can't hold `@import`. */
	readonly #constructed: boolean;

	constructor(
		owner: ListOwner,
		{ context, constructed = false }: { context: Context; constructed?: boolean },
	) {
		this.owner = owner;
		this.#context = context;
		this.#constructed = constructed;
	}

	/** Fills the list from rules read from source, dropping the ones CSSOM wouldn't keep. */
	load(raws: readonly RawRule[]): void {
		for (const raw of raws) {
			const rule = createRule(raw, this.#context);
			if (rule === null || (this.#constructed && rule instanceof CSSImportRule)) {
				continue;
			}
			if (this.#context === 'top' && !canPrecede(this.rules, { rule, index: this.rules.length })) {
				continue;
			}
			this.#attach(rule);
			this.rules.push(rule);
		}
	}

	insert(text: string, index: number): number {
		const normal = index >>> 0;
		if (normal > this.rules.length) {
			throw new DOMException(`There is no index ${normal} to insert a rule at`, 'IndexSizeError');
		}
		const raws = this.#context === 'nested' ? rulesOfBlock(text) : parseRuleList(text);
		const raw = raws.length === 1 && isWholeText(raws[0]!, text) ? raws[0]! : undefined;
		if (
			this.#context !== 'top' &&
			raw?.block === null &&
			(raw.name === 'import' || raw.name === 'namespace')
		) {
			throw new DOMException(
				`@${raw.name} can only be at a sheet's top level`,
				'HierarchyRequestError',
			);
		}
		const rule = raw === undefined ? null : createRule(raw, this.#context);
		if (rule === null) {
			throw new DOMException(`Couldn't parse the rule '${text}'`, 'SyntaxError');
		}
		if (this.#constructed && rule instanceof CSSImportRule) {
			throw new DOMException("A constructed sheet can't import", 'SyntaxError');
		}
		if (this.#context === 'top' && !canPrecede(this.rules, { rule, index: normal })) {
			throw new DOMException(`Can't insert ${text} at index ${normal}`, 'HierarchyRequestError');
		}
		if (
			rule instanceof CSSNamespaceRule &&
			this.rules.some(
				(other) => !(other instanceof CSSImportRule || other instanceof CSSNamespaceRule),
			)
		) {
			throw new DOMException(
				"Can't add @namespace to a sheet with other rules",
				'InvalidStateError',
			);
		}
		this.#attach(rule);
		this.rules.splice(normal, 0, rule);
		this.owner.changed();
		return normal;
	}

	delete(index: number): void {
		const normal = index >>> 0;
		const rule = this.rules[normal];
		if (rule === undefined) {
			throw new DOMException(`There is no rule at index ${normal}`, 'IndexSizeError');
		}
		if (
			rule instanceof CSSNamespaceRule &&
			this.rules.some(
				(other) => !(other instanceof CSSImportRule || other instanceof CSSNamespaceRule),
			)
		) {
			throw new DOMException(
				"Can't remove @namespace from a sheet with other rules",
				'InvalidStateError',
			);
		}
		this.rules.splice(normal, 1);
		containers.delete(rule);
		this.owner.changed();
	}

	/** Lets every rule go, as a sheet replacing its text does. */
	detach(): void {
		for (const rule of this.rules.splice(0)) {
			containers.delete(rule);
		}
	}

	#attach(rule: CSSRule): void {
		containers.set(rule, this);
	}
}

/** Whether `raw` is all of `text` but whitespace and comments, as parsing a single rule requires. */
function isWholeText(raw: RawRule, text: string): boolean {
	const rest = text.replace(raw.source, '');
	return rest.replaceAll(/\/\*[\s\S]*?(?:\*\/|$)/g, '').trim() === '';
}

/** The rules a nested block's text holds, as `insertRule` on a style rule reads it. */
function rulesOfBlock(text: string): RawRule[] {
	const items = parseBlockContents(text);
	return items.every((item) => 'rule' in item)
		? items.map((item) => (item as { rule: RawRule }).rule)
		: [];
}

/**
 * Whether `rule` can go at `index` among a sheet's top-level `rules`: `@import` before every rule but another
 * `@import`, then `@namespace`, then the rest. `@layer` statements can go anywhere among them.
 * https://drafts.csswg.org/cssom/#insert-a-css-rule
 */
function canPrecede(
	rules: readonly CSSRule[],
	{ rule, index }: { rule: CSSRule; index: number },
): boolean {
	if (rule instanceof CSSLayerStatementRule) {
		return true;
	}
	const rank = (other: CSSRule): number =>
		other instanceof CSSImportRule ? 0 : other instanceof CSSNamespaceRule ? 1 : 2;
	const own = rank(rule);
	const counted = (other: CSSRule): boolean => !(other instanceof CSSLayerStatementRule);
	return (
		rules
			.slice(0, index)
			.filter(counted)
			.every((other) => rank(other) <= own) &&
		rules
			.slice(index)
			.filter(counted)
			.every((other) => rank(other) >= own)
	);
}

/** Checks top-level selectors, so that a rule CSS would drop isn't kept. One document serves every check. */
let validator: { document: StyleDocument; element: number } | undefined;

function isValidSelector(selector: string): boolean {
	if (validator === undefined) {
		const document = new StyleDocument();
		const element = document.tree.createElement('html', HTML_NS, []);
		document.tree.insert(0, element, null);
		validator = { document, element };
	}
	try {
		validator.document.matches(validator.element, selector);
		return true;
	} catch (error) {
		if (!(error instanceof SelectorError)) {
			throw error;
		}
		// A namespace prefix is only known to the sheet that declares it.
		return selector.includes('|');
	}
}

/** The rule CSSOM makes of `raw` where it was read, or null for one it drops. */
function createRule(raw: RawRule, context: Context): CSSRule | null {
	if (raw.name === null) {
		if (raw.block === null) {
			return null;
		}
		if (context === 'keyframes') {
			return normalKeyText(raw.prelude) === null ? null : new CSSKeyframeRule(raw);
		}
		if ((context === 'top' || context === 'group') && !isValidSelector(raw.prelude)) {
			return null;
		}
		return new CSSStyleRule(raw);
	}
	const Rule = AT_RULES[raw.name];
	if (Rule === undefined) {
		return raw.block !== null && UNMODELED_AT_RULES.has(raw.name)
			? new CSSUnknownRule(raw.source)
			: null;
	}
	return Rule.create(raw, context);
}

/** Fills `style` from declarations as written, without marking its rule changed. */
function declarationsOf(rule: CSSRule, text: string): StyleDeclaration {
	const style = new StyleDeclaration(() => ruleChanged(rule));
	parseStyleAttributeInto(style, text);
	return style;
}

/** A rule whose block holds rules: `@media`, `@supports` and the like. https://drafts.csswg.org/cssom/#cssgroupingrule */
export class CSSGroupingRule extends CSSRule {
	readonly #rules: RuleContainer;

	/** @internal */
	constructor(raw: RawRule, context: Context) {
		super(raw.source);
		// Nested in a style rule, a grouping rule's declarations become rules of their own.
		const nested = context === 'nested';
		this.#rules = new RuleContainer(
			{ sheet: null, rule: this, changed: () => ruleChanged(this) },
			{ context: nested ? 'nested' : 'group' },
		);
		const block = raw.block ?? '';
		this.#rules.load(nested ? nestedRulesOf(block) : parseRuleList(block));
	}

	get cssRules(): CSSRuleList {
		return this.#rules.list;
	}

	insertRule(rule: string, index = 0): number {
		return this.#rules.insert(`${rule}`, index);
	}

	deleteRule(index: number): void {
		this.#rules.delete(index);
	}

	/** @internal */
	static rulesOf(rule: CSSGroupingRule): readonly CSSRule[] {
		return rule.#rules.rules;
	}
}

/**
 * A nested block's rules, its declarations included: a run of declarations between rules becomes a
 * `CSSNestedDeclarations` rule, as it keeps its place in the cascade.
 */
function nestedRulesOf(block: string): RawRule[] {
	return parseBlockContents(block).map((item) =>
		'rule' in item
			? item.rule
			: {
					name: NESTED_DECLARATIONS,
					prelude: '',
					block: item.declarations,
					source: item.declarations,
				},
	);
}

/** A conditional group rule with a prelude of its own. */
export abstract class CSSConditionRule extends CSSGroupingRule {
	#condition: string;

	constructor(raw: RawRule, context: Context) {
		super(raw, context);
		this.#condition = raw.prelude;
	}

	get conditionText(): string {
		return this.#condition;
	}

	/** @internal */
	static setCondition(rule: CSSConditionRule, text: string): void {
		rule.#condition = text;
		ruleChanged(rule);
	}

	/** @internal */
	static head(rule: CSSConditionRule): string {
		return rule.#condition;
	}
}

/** https://drafts.csswg.org/css-conditional/#the-cssmediarule-interface */
export class CSSMediaRule extends CSSConditionRule {
	#media: MediaList | undefined;

	override get type(): number {
		return CSSRule.MEDIA_RULE;
	}

	get media(): MediaList {
		this.#media ??= mediaListFor({
			get: () => CSSConditionRule.head(this),
			set: (text) => CSSConditionRule.setCondition(this, text),
		});
		return this.#media;
	}

	set media(text: string) {
		this.media.mediaText = `${text}`;
	}

	override get conditionText(): string {
		return this.media.mediaText;
	}
}

/** https://drafts.csswg.org/css-conditional/#the-csssupportsrule-interface */
export class CSSSupportsRule extends CSSConditionRule {
	override get type(): number {
		return CSSRule.SUPPORTS_RULE;
	}
}

/** https://drafts.csswg.org/css-conditional-5/#the-csscontainerrule-interface */
export class CSSContainerRule extends CSSConditionRule {}

/** https://drafts.csswg.org/css-cascade-5/#the-csslayerblockrule-interface */
export class CSSLayerBlockRule extends CSSGroupingRule {
	readonly name: string;

	/** @internal */
	constructor(raw: RawRule, context: Context) {
		super(raw, context);
		this.name = raw.prelude;
	}
}

/** https://drafts.csswg.org/css-cascade-6/#the-cssscoperule-interface */
export class CSSScopeRule extends CSSGroupingRule {
	readonly #prelude: string;

	/** @internal */
	constructor(raw: RawRule, context: Context) {
		super(raw, context);
		this.#prelude = raw.prelude;
	}

	/** @internal */
	static head(rule: CSSScopeRule): string {
		return rule.#prelude;
	}
}

/** https://drafts.csswg.org/css-transitions-2/#the-cssstartingstylerule-interface */
export class CSSStartingStyleRule extends CSSGroupingRule {}

/** Builds the MediaList class without importing it, which would make a cycle with style-sheet.ts. */
let mediaListFor: (source: { get(): string; set(text: string): void }) => MediaList;

export function setMediaListFactory(factory: typeof mediaListFor): void {
	mediaListFor = factory;
}

/** https://drafts.csswg.org/cssom/#the-cssstylerule-interface */
export class CSSStyleRule extends CSSGroupingRule {
	#selector: string;
	readonly #style: StyleDeclaration;

	/** @internal */
	constructor(raw: RawRule) {
		const items = parseBlockContents(raw.block ?? '');
		// Declarations before the first nested rule are the rule's own; later ones are nested declarations.
		const first = items[0];
		const own = first !== undefined && 'declarations' in first ? first.declarations : '';
		const rest = own === '' ? items : items.slice(1);
		super(
			{
				...raw,
				block: rest
					.map((item) => ('rule' in item ? item.rule.source : `${item.declarations}`))
					.join('\n'),
			},
			'nested',
		);
		this.#selector = raw.prelude.replaceAll(/\s+/g, ' ');
		this.#style = declarationsOf(this, own);
	}

	override get type(): number {
		return CSSRule.STYLE_RULE;
	}

	get selectorText(): string {
		return this.#selector;
	}

	/** Changes the rule's selector, unless `text` isn't a valid one. */
	set selectorText(text: string) {
		const selector = `${text}`.trim().replaceAll(/\s+/g, ' ');
		const topLevel = this.parentRule === null;
		if (selector === '' || (topLevel && !isValidSelector(selector))) {
			return;
		}
		this.#selector = selector;
		ruleChanged(this);
	}

	get style(): StyleDeclaration {
		return this.#style;
	}

	set style(text: string) {
		this.#style.cssText = `${text}`;
	}
}

/** https://drafts.csswg.org/css-nesting/#cssnesteddeclarations */
export class CSSNestedDeclarations extends CSSRule {
	readonly #style: StyleDeclaration;

	/** @internal */
	constructor(raw: RawRule) {
		super(raw.source);
		this.#style = declarationsOf(this, raw.block ?? '');
	}

	override get type(): number {
		return CSSRule.STYLE_RULE;
	}

	get style(): StyleDeclaration {
		return this.#style;
	}

	set style(text: string) {
		this.#style.cssText = `${text}`;
	}
}

/** The parts of an `@import` prelude: its URL, then an optional layer, supports condition and media list. */
interface ImportPrelude {
	href: string;
	layerName: string | null;
	supportsText: string | null;
	media: string;
}

function parseImportPrelude(prelude: string): ImportPrelude {
	const url = /^(?:url\(\s*(["']?)(.*?)\1\s*\)|(["'])(.*?)\3)\s*/i.exec(prelude);
	let rest = url ? prelude.slice(url[0].length) : prelude;
	let layerName: string | null = null;
	const layer = /^layer(?:\(\s*([^)]*?)\s*\))?(?=\s|$|,)\s*/i.exec(rest);
	if (layer) {
		layerName = layer[1] ?? '';
		rest = rest.slice(layer[0].length);
	}
	let supportsText: string | null = null;
	if (/^supports\(/i.test(rest)) {
		let depth = 0;
		let index = 'supports'.length;
		for (; index < rest.length; index++) {
			depth += rest[index] === '(' ? 1 : rest[index] === ')' ? -1 : 0;
			if (depth === 0) {
				break;
			}
		}
		supportsText = rest.slice('supports('.length, index).trim();
		rest = rest.slice(index + 1).trim();
	}
	return { href: url?.[2] ?? url?.[4] ?? '', layerName, supportsText, media: rest.trim() };
}

/** https://drafts.csswg.org/cssom/#the-cssimportrule-interface. The engine loads nothing, so `styleSheet` is null. */
export class CSSImportRule extends CSSRule {
	readonly #parts: ImportPrelude;
	#media: MediaList | undefined;

	/** @internal */
	constructor(raw: RawRule) {
		super(raw.source);
		this.#parts = parseImportPrelude(raw.prelude);
	}

	override get type(): number {
		return CSSRule.IMPORT_RULE;
	}

	get href(): string {
		return this.#parts.href;
	}

	get layerName(): string | null {
		return this.#parts.layerName;
	}

	get supportsText(): string | null {
		return this.#parts.supportsText;
	}

	get media(): MediaList {
		this.#media ??= mediaListFor({
			get: () => this.#parts.media,
			set: (text) => {
				this.#parts.media = text;
				ruleChanged(this);
			},
		});
		return this.#media;
	}

	get styleSheet(): CSSStyleSheet | null {
		return null;
	}
}

/** https://drafts.csswg.org/cssom/#the-cssnamespacerule-interface */
export class CSSNamespaceRule extends CSSRule {
	readonly prefix: string;
	readonly namespaceURI: string;

	/** @internal */
	constructor(raw: RawRule) {
		super(raw.source);
		const match = /^(?:([^\s"'(]+)\s+)?(?:url\(\s*)?(["']?)(.*?)\2\s*\)?$/i.exec(raw.prelude);
		this.prefix = match?.[1] ?? '';
		this.namespaceURI = match?.[3] ?? '';
	}

	override get type(): number {
		return CSSRule.NAMESPACE_RULE;
	}
}

/** https://drafts.csswg.org/css-cascade-5/#the-csslayerstatementrule-interface */
export class CSSLayerStatementRule extends CSSRule {
	readonly nameList: readonly string[];

	/** @internal */
	constructor(raw: RawRule) {
		super(raw.source);
		this.nameList = Object.freeze(raw.prelude.split(',').map((name) => name.trim()));
	}
}

/** https://drafts.csswg.org/css-fonts/#cssfontfacerule. Its descriptors aren't properties, so it keeps its text. */
export class CSSFontFaceRule extends CSSRule {
	override get type(): number {
		return CSSRule.FONT_FACE_RULE;
	}
}

/** https://drafts.csswg.org/cssom/#the-csspagerule-interface */
export class CSSPageRule extends CSSRule {
	#selector: string;
	readonly #style: StyleDeclaration;

	/** @internal */
	constructor(raw: RawRule) {
		super(raw.source);
		this.#selector = raw.prelude;
		this.#style = declarationsOf(this, raw.block ?? '');
	}

	override get type(): number {
		return CSSRule.PAGE_RULE;
	}

	get selectorText(): string {
		return this.#selector;
	}

	set selectorText(text: string) {
		this.#selector = `${text}`.trim();
		ruleChanged(this);
	}

	get style(): StyleDeclaration {
		return this.#style;
	}
}

/** Each `@keyframes` rule's name and keyframes. Kept outside it since the rule is a proxy, for its indexed getter. */
const keyframesState = new WeakMap<CSSKeyframesRule, { name: string; rules: RuleContainer }>();

/** https://drafts.csswg.org/css-animations/#interface-csskeyframesrule */
export class CSSKeyframesRule extends CSSRule {
	readonly [index: number]: CSSKeyframeRule;

	/** @internal */
	constructor(raw: RawRule) {
		super(raw.source);
		const rules = new RuleContainer(
			{ sheet: null, rule: null, changed: () => ruleChanged(rule) },
			{ context: 'keyframes' },
		);
		const rule = liveList(this, () => rules.rules);
		// The rules inside name the proxy, which is what the page holds, as their parent.
		rules.owner.rule = rule;
		sources.set(rule, raw.source);
		keyframesState.set(rule, { name: keyframesName(raw.prelude), rules });
		rules.load(parseRuleList(raw.block ?? ''));
		return rule;
	}

	override get type(): number {
		return CSSRule.KEYFRAMES_RULE;
	}

	get name(): string {
		return keyframesState.get(this)!.name;
	}

	set name(value: string) {
		keyframesState.get(this)!.name = `${value}`;
		ruleChanged(this);
	}

	get cssRules(): CSSRuleList {
		return keyframesState.get(this)!.rules.list;
	}

	get length(): number {
		return keyframesState.get(this)!.rules.rules.length;
	}

	appendRule(rule: string): void {
		const { rules } = keyframesState.get(this)!;
		try {
			rules.insert(`${rule}`, rules.rules.length);
		} catch {
			// An invalid keyframe is ignored.
		}
	}

	deleteRule(select: string): void {
		const index = indexOfKeyframe(this, `${select}`);
		if (index >= 0) {
			keyframesState.get(this)!.rules.delete(index);
		}
	}

	findRule(select: string): CSSKeyframeRule | null {
		const index = indexOfKeyframe(this, `${select}`);
		return (keyframesState.get(this)!.rules.rules[index] as CSSKeyframeRule | undefined) ?? null;
	}

	/** @internal */
	static rulesOf(rule: CSSKeyframesRule): readonly CSSRule[] {
		return keyframesState.get(rule)!.rules.rules;
	}
}

/** A `@keyframes` name as written, an identifier or a string. */
function keyframesName(prelude: string): string {
	const quoted = /^(["'])(.*)\1$/s.exec(prelude);
	return quoted ? quoted[2]! : prelude;
}

/** Names that can't be written as an identifier after `@keyframes`, so they serialize as strings. */
const KEYWORD_NAMES = new Set([
	'initial',
	'inherit',
	'unset',
	'revert',
	'revert-layer',
	'default',
	'none',
]);

function serializeKeyframesName(name: string): string {
	return KEYWORD_NAMES.has(name.toLowerCase()) ||
		!/^-?[_a-zA-Z\u0080-\uFFFF][-_a-zA-Z0-9\u0080-\uFFFF]*$/.test(name)
		? JSON.stringify(name)
		: name;
}

/** The last keyframe of `rule` whose selector is `select`, as the spec matches them. */
function indexOfKeyframe(rule: CSSKeyframesRule, select: string): number {
	const key = normalKeyText(select);
	return CSSKeyframesRule.rulesOf(rule).findLastIndex(
		(keyframe) => (keyframe as CSSKeyframeRule).keyText === key,
	);
}

/**
 * A keyframe selector as it serializes: `from` and `to` as percentages, and each percentage as its number; null
 * unless every key is one from 0% to 100%.
 */
function normalKeyText(text: string): string | null {
	const keys = text.split(',').map((key) => {
		const trimmed = key.trim().toLowerCase();
		if (trimmed === 'from') {
			return '0%';
		}
		if (trimmed === 'to') {
			return '100%';
		}
		const match = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)%$/.exec(trimmed);
		const value = match ? Number(match[1]) : Number.NaN;
		return value >= 0 && value <= 100 ? `${value}%` : null;
	});
	return keys.includes(null) ? null : keys.join(', ');
}

/** https://drafts.csswg.org/css-animations/#interface-csskeyframerule */
export class CSSKeyframeRule extends CSSRule {
	#keyText: string;
	readonly #style: StyleDeclaration;

	/** @internal */
	constructor(raw: RawRule) {
		super(raw.source);
		this.#keyText = normalKeyText(raw.prelude) ?? raw.prelude;
		this.#style = declarationsOf(this, raw.block ?? '');
	}

	override get type(): number {
		return CSSRule.KEYFRAME_RULE;
	}

	get keyText(): string {
		return this.#keyText;
	}

	/** Changes the keyframe's selector; throws for an invalid one. */
	set keyText(text: string) {
		const keyText = normalKeyText(`${text}`);
		if (keyText === null) {
			throw new DOMException(`${text} is not a keyframe selector`, 'SyntaxError');
		}
		this.#keyText = keyText;
		ruleChanged(this);
	}

	get style(): StyleDeclaration {
		return this.#style;
	}
}

/**
 * An at-rule CSSOM has an interface for that ui doesn't model yet, such as `@property` or `@counter-style`. It keeps
 * its text, so the cascade still has it after the sheet changes. Not exposed as a global.
 */
class CSSUnknownRule extends CSSRule {}

/** The at-rules with a block that CSS defines and ui keeps as text. Any other is dropped, as CSS drops it. */
const UNMODELED_AT_RULES = new Set([
	'property',
	'counter-style',
	'font-feature-values',
	'font-palette-values',
	'view-transition',
	'position-try',
	'color-profile',
	'function',
	'custom-media',
]);

/** The at-rules ui models, by name, with how to make each. */
const AT_RULES: Record<string, { create(raw: RawRule, context: Context): CSSRule | null }> = {
	media: { create: (raw, context) => (raw.block === null ? null : new CSSMediaRule(raw, context)) },
	supports: {
		create: (raw, context) => (raw.block === null ? null : new CSSSupportsRule(raw, context)),
	},
	container: {
		create: (raw, context) => (raw.block === null ? null : new CSSContainerRule(raw, context)),
	},
	scope: { create: (raw, context) => (raw.block === null ? null : new CSSScopeRule(raw, context)) },
	'starting-style': {
		create: (raw, context) => (raw.block === null ? null : new CSSStartingStyleRule(raw, context)),
	},
	layer: {
		create: (raw, context) =>
			raw.block === null
				? raw.prelude === ''
					? null
					: new CSSLayerStatementRule(raw)
				: new CSSLayerBlockRule(raw, context),
	},
	import: {
		create: (raw, context) =>
			raw.block === null && context === 'top' ? new CSSImportRule(raw) : null,
	},
	namespace: {
		create: (raw, context) =>
			raw.block === null && context === 'top' ? new CSSNamespaceRule(raw) : null,
	},
	'font-face': { create: (raw) => (raw.block === null ? null : new CSSFontFaceRule(raw.source)) },
	page: { create: (raw) => (raw.block === null ? null : new CSSPageRule(raw)) },
	keyframes: { create: (raw) => (raw.block === null ? null : new CSSKeyframesRule(raw)) },
	'-webkit-keyframes': { create: (raw) => (raw.block === null ? null : new CSSKeyframesRule(raw)) },
	[NESTED_DECLARATIONS]: { create: (raw) => new CSSNestedDeclarations(raw) },
};

serializers.set(CSSStyleRule, (rule: CSSStyleRule, child) => {
	const declarations = rule.style.cssText;
	const children = CSSGroupingRule.rulesOf(rule).map(child);
	if (children.length === 0) {
		return declarations === ''
			? `${rule.selectorText} { }`
			: `${rule.selectorText} { ${declarations} }`;
	}
	return serializeBlock(
		rule.selectorText,
		declarations === '' ? children : [declarations, ...children],
	);
});
serializers.set(CSSNestedDeclarations, (rule: CSSNestedDeclarations) => rule.style.cssText);
serializers.set(CSSMediaRule, (rule: CSSMediaRule, child) =>
	serializeBlock(`@media ${rule.conditionText}`, CSSGroupingRule.rulesOf(rule).map(child)),
);
serializers.set(CSSSupportsRule, (rule: CSSSupportsRule, child) =>
	serializeBlock(`@supports ${rule.conditionText}`, CSSGroupingRule.rulesOf(rule).map(child)),
);
serializers.set(CSSContainerRule, (rule: CSSContainerRule, child) =>
	serializeBlock(`@container ${rule.conditionText}`, CSSGroupingRule.rulesOf(rule).map(child)),
);
serializers.set(CSSLayerBlockRule, (rule: CSSLayerBlockRule, child) =>
	serializeBlock(
		rule.name === '' ? '@layer' : `@layer ${rule.name}`,
		CSSGroupingRule.rulesOf(rule).map(child),
	),
);
serializers.set(CSSScopeRule, (rule: CSSScopeRule, child) => {
	const prelude = CSSScopeRule.head(rule);
	return serializeBlock(
		prelude === '' ? '@scope' : `@scope ${prelude}`,
		CSSGroupingRule.rulesOf(rule).map(child),
	);
});
serializers.set(CSSStartingStyleRule, (rule: CSSStartingStyleRule, child) =>
	serializeBlock('@starting-style', CSSGroupingRule.rulesOf(rule).map(child)),
);
serializers.set(
	CSSLayerStatementRule,
	(rule: CSSLayerStatementRule) => `@layer ${rule.nameList.join(', ')};`,
);
serializers.set(CSSImportRule, (rule: CSSImportRule) => {
	const layer =
		rule.layerName === null ? '' : rule.layerName === '' ? ' layer' : ` layer(${rule.layerName})`;
	const supports = rule.supportsText === null ? '' : ` supports(${rule.supportsText})`;
	const media = rule.media.mediaText === '' ? '' : ` ${rule.media.mediaText}`;
	return `@import url(${JSON.stringify(rule.href)})${layer}${supports}${media};`;
});
serializers.set(CSSNamespaceRule, (rule: CSSNamespaceRule) => {
	const prefix = rule.prefix === '' ? '' : `${rule.prefix} `;
	return `@namespace ${prefix}url(${JSON.stringify(rule.namespaceURI)});`;
});
serializers.set(CSSPageRule, (rule: CSSPageRule) => {
	const head = rule.selectorText === '' ? '@page' : `@page ${rule.selectorText}`;
	const declarations = rule.style.cssText;
	return declarations === '' ? `${head} { }` : `${head} { ${declarations} }`;
});
serializers.set(CSSKeyframesRule, (rule: CSSKeyframesRule, child) =>
	serializeBlock(
		`@keyframes ${serializeKeyframesName(rule.name)}`,
		CSSKeyframesRule.rulesOf(rule).map(child),
	),
);
serializers.set(CSSKeyframeRule, (rule: CSSKeyframeRule) => {
	const declarations = rule.style.cssText;
	return declarations === '' ? `${rule.keyText} { }` : `${rule.keyText} { ${declarations} }`;
});

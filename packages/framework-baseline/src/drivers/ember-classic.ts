import Component, { setComponentTemplate } from 'ember-source/@ember/component/index.js';
import Route from 'ember-source/@ember/routing/route.js';
import { action, computed } from 'ember-source/@ember/object/index.js';
import { htmlSafe } from 'ember-source/@ember/template/index.js';
import { trackedObject } from 'ember-source/@ember/reactive/collections.js';
import { createTemplateFactory } from 'ember-source/@ember/template-factory/index.js';
import { precompile } from 'ember-source/ember-template-compiler/index.js';
import type { Driver, Props } from '../scenario.ts';
import { boot } from './ember-application.ts';

/** Loose-mode template, precompiled the way a classic build does it. */
function hbs(source: string, moduleName: string): ReturnType<typeof createTemplateFactory> {
	const wire = precompile(source, { strictMode: false, moduleName });
	// eslint-disable-next-line no-new-func -- the precompiler emits a JS object literal.
	return createTemplateFactory(new Function(`return ${wire}`)());
}

/** Ember's types only describe `action` as a decorator; `extend` also accepts `action(fn)`. */
const bound = action as unknown as <Method extends (...args: never[]) => void>(
	method: Method,
) => Method;

/**
 * Classic Ember as 7.x still ships it: `Component.extend` with `classNameBindings` and
 * `attributeBindings`, computed properties, curly invocation with two-way bound args, the
 * built-in `<Input>`/`<Textarea>` components, an `onchange` property handler, and a `click()`
 * method delivered by the event dispatcher. The `{{action}}` modifier was removed in 7.0
 * (RFC 1006), so element handlers use `{{on}}` with bound methods.
 */
export const driver: Driver = {
	async mount(container, initial) {
		const props = trackedObject<Props>({ ...initial });

		// Colocated templates (`component.js` + `component.hbs`) compile to `setComponentTemplate`;
		// the strict resolver does not look up `templates/components/*`.
		const ScenarioApp = Component.extend({
			// Wrapped components add an `ember-view` class, which the scenario's `#app` must not carry.
			tagName: '',
			count: 0,
			pings: 0,
			text: '',
			area: '',
			checked: false,
			choice: 'a',
			style: computed('color', function (this: { color: string }) {
				return htmlSafe(`color: ${this.color}`);
			}),
			choseA: computed('choice', function (this: { choice: string }) {
				return this.choice === 'a';
			}),
			choseB: computed('choice', function (this: { choice: string }) {
				return this.choice === 'b';
			}),
			// `action()` binds the method, as the `@action` decorator does in a class body.
			inc: bound(function (this: { incrementProperty(key: string): void }) {
				this.incrementProperty('count');
			}),
			ping: bound(function (this: { incrementProperty(key: string): void }) {
				this.incrementProperty('pings');
			}),
			choose: bound(function (this: { set(key: string, value: string): void }, event: Event) {
				this.set('choice', (event.target as HTMLSelectElement).value);
			}),
		});

		// Classic components handle DOM events with methods; the dispatcher delegates from the root.
		const PingButton = Component.extend({
			tagName: 'button',
			elementId: 'ping',
			classNameBindings: ['listen:listening'],
			attributeBindings: ['type'],
			type: 'button',
			click(this: { listen: boolean; onPing(): void }) {
				if (this.listen) this.onPing();
			},
		});

		setComponentTemplate(
			hbs(
				`<div id="app" class={{this.className}} style={{this.style}}>
						<button id="inc" type="button" {{on "click" this.inc}}>{{this.count}}</button>
						{{#ping-button listen=this.listen onPing=this.ping}}{{this.pings}}{{/ping-button}}
						<ul>{{#each this.items key="@identity" as |item|}}<li>{{item}}</li>{{/each}}</ul>
						{{#if this.show}}<p id="cond">shown</p>{{/if}}
						<div id="html">{{{this.html}}}</div>
						<Input id="text" @value={{this.text}} />
						<span id="echo">{{this.text}}</span>
						<Textarea id="area" @value={{this.area}} />
						<span id="area-echo">{{this.area}}</span>
						<Input id="check" @type="checkbox" @checked={{this.checked}} />
						<span id="check-echo">{{if this.checked "on" "off"}}</span>
						<select id="choice" onchange={{this.choose}}>
							<option value="a" selected={{this.choseA}}>A</option>
							<option value="b" selected={{this.choseB}}>B</option>
						</select>
						<span id="choice-echo">{{this.choice}}</span>
						<svg><circle r={{this.radius}}></circle></svg>
						</div>`,
				'app/components/scenario-app.hbs',
			),
			ScenarioApp,
		);

		const ApplicationRoute = Route.extend({
			model() {
				return props;
			},
		});

		return boot(container, {
			props,
			modules: {
				'./routes/application': { default: ApplicationRoute },
				'./templates/application': {
					default: hbs(
						`{{scenario-app items=@model.items show=@model.show className=@model.className
							color=@model.color html=@model.html radius=@model.radius listen=@model.listen}}`,
						'app/templates/application.hbs',
					),
				},
				'./components/scenario-app': { default: ScenarioApp },
				'./components/ping-button': { default: PingButton },
			},
		});
	},
};

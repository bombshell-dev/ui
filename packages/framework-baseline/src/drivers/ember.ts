import { renderComponent, renderSettled } from 'ember-source/@ember/renderer/index.js';
import { template } from 'ember-source/@ember/template-compiler/runtime.js';
import { on } from 'ember-source/@ember/modifier/index.js';
import { trustHTML } from 'ember-source/@ember/template/index.js';
import { trackedObject } from 'ember-source/@ember/reactive/collections.js';
import type { Driver, Props } from '../scenario.ts';

/**
 * The scenario app as a strict-mode (`<template>` tag) component reading `props` from closure
 * scope. The template is compiled at runtime; a build would precompile it to the same wire
 * format, so the DOM calls the VM makes are the same.
 */
export function scenarioComponent(initial: Props): { App: object; props: Props } {
	const props = trackedObject<Props>({ ...initial });
	const state = trackedObject({
		count: 0,
		pings: 0,
		text: '',
		area: '',
		checked: false,
		choice: 'a',
	});
	const inc = (): void => void state.count++;
	const ping = (): void => void state.pings++;
	const ignore = (): void => {};
	// `{{on}}` removes the old listener and adds the new one when its handler changes.
	const pingHandler = (listen: boolean): (() => void) => (listen ? ping : ignore);
	const setText = (event: Event): void => {
		state.text = (event.currentTarget as HTMLInputElement).value;
	};
	const setArea = (event: Event): void => {
		state.area = (event.currentTarget as HTMLTextAreaElement).value;
	};
	const setChecked = (event: Event): void => {
		state.checked = (event.currentTarget as HTMLInputElement).checked;
	};
	const setChoice = (event: Event): void => {
		state.choice = (event.currentTarget as HTMLSelectElement).value;
	};
	const style = (color: string): string => `color: ${color}`;
	const onOff = (checked: boolean): string => (checked ? 'on' : 'off');

	const App = template(
		`<div id="app" class={{props.className}} style={{style props.color}}>
				<button id="inc" type="button" {{on "click" inc}}>{{state.count}}</button>
				<button id="ping" type="button" {{on "click" (pingHandler props.listen)}}>{{state.pings}}</button>
				<ul>{{#each props.items key="@identity" as |item|}}<li>{{item}}</li>{{/each}}</ul>
				{{#if props.show}}<p id="cond">shown</p>{{/if}}
				<div id="html">{{trustHTML props.html}}</div>
				<input id="text" value={{state.text}} {{on "input" setText}} />
				<span id="echo">{{state.text}}</span>
				<textarea id="area" value={{state.area}} {{on "input" setArea}}></textarea>
				<span id="area-echo">{{state.area}}</span>
				<input id="check" type="checkbox" checked={{state.checked}} {{on "change" setChecked}} />
				<span id="check-echo">{{onOff state.checked}}</span>
				<select id="choice" {{on "change" setChoice}}>
					<option value="a" selected={{eqA state.choice}}>A</option>
					<option value="b" selected={{eqB state.choice}}>B</option>
				</select>
				<span id="choice-echo">{{state.choice}}</span>
				<svg><circle r={{props.radius}}></circle></svg>
			</div>`,
		{
			scope: () => ({
				on,
				trustHTML,
				props,
				state,
				inc,
				pingHandler,
				setText,
				setArea,
				setChecked,
				setChoice,
				style,
				onOff,
				eqA: (choice: string) => choice === 'a',
				eqB: (choice: string) => choice === 'b',
			}),
		},
	);
	return { App, props };
}

/** Renders with `renderComponent` (RFC 1099): no application, owner, resolver, or router. */
export const driver: Driver = {
	async mount(container, initial) {
		const { App, props } = scenarioComponent(initial);
		const result = renderComponent(App, { into: container });
		await renderSettled();

		return {
			async update(next) {
				Object.assign(props, next);
				await renderSettled();
			},
			async flush() {
				await renderSettled();
			},
			async unmount() {
				result.destroy();
				await renderSettled();
			},
		};
	},
};

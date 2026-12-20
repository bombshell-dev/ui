import Application from 'ember-source/@ember/application/index.js';
import type ApplicationInstance from 'ember-source/@ember/application/instance.js';
import EmberRouter from 'ember-source/@ember/routing/router.js';
import { run } from 'ember-source/@ember/runloop/index.js';
import { renderSettled } from 'ember-source/@ember/renderer/index.js';
import { template } from 'ember-source/@ember/template-compiler/runtime.js';
import type { Driver, Props } from '../scenario.ts';
import { scenarioComponent } from './ember.ts';

/**
 * The same component as the route template of a booted `Application`: strict resolver, router
 * with `none` location, `{{outlet}}`, and the (lazy) event dispatcher. Recorded
 * against the `application` optional module of the Ember profile.
 */
export const driver: Driver = { mount: (container, initial) => boot(container, { initial }) };

interface BootOptions {
	initial: Props;
	/** Selects Ember's server (`serialize`) or rehydrating builder instead of the client one. */
	renderMode?: 'serialize' | 'rehydrate';
}

/** Boots the scenario app into `container`. */
export async function boot(
	container: HTMLElement,
	{ initial, renderMode }: BootOptions,
): ReturnType<Driver['mount']> {
	const { App: Scenario, props } = scenarioComponent(initial);

	class Router extends EmberRouter {
		override location = 'none';
		override rootURL = '/';
	}
	Router.map(function () {});

	const app = Application.create({
		autoboot: false,
		rootElement: container,
		modules: {
			'./router': { default: Router },
			'./templates/application': {
				default: template('<Scenario />', { scope: () => ({ Scenario }) }),
			},
		},
	});
	// Ember's `hasDOM` check fails under happy-dom's globals (`self.Object !== Object`), which
	// would boot a non-interactive (FastBoot-style) instance; a browser passes it.
	const instance = (await app.visit('/', {
		// Typed as SimpleDOM's element, which a DOM element satisfies structurally except for
		// `nodeValue` (always null on elements).
		rootElement: container as unknown as string,
		isBrowser: true,
		// Serializing is what FastBoot does on the server: render once, no interactivity.
		isInteractive: renderMode !== 'serialize',
		document,
		location: 'none',
		_renderMode: renderMode,
	})) as ApplicationInstance;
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
			run(() => {
				instance.destroy();
				app.destroy();
			});
			await renderSettled();
		},
	};
}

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
export const driver: Driver = {
	mount: (container, initial) => boot(container, strictApp(initial)),
};

/** The strict scenario component as the application template. */
export function strictApp(initial: Props): Pick<BootOptions, 'props' | 'modules'> {
	const { App: Scenario, props } = scenarioComponent(initial);
	return {
		props,
		modules: {
			'./templates/application': {
				default: template('<Scenario />', { scope: () => ({ Scenario }) }),
			},
		},
	};
}

interface BootOptions {
	/** Tracked props the app reads; `update` assigns into them. */
	props: Props;
	/** App modules for the strict resolver, keyed `./<type>s/<name>`; the router is added. */
	modules: Record<string, unknown>;
	/** Selects Ember's server (`serialize`) or rehydrating builder instead of the client one. */
	renderMode?: 'serialize' | 'rehydrate';
}

/** Boots an app into `container` and visits `/`. */
export async function boot(
	container: HTMLElement,
	{ props, modules, renderMode }: BootOptions,
): ReturnType<Driver['mount']> {
	class Router extends EmberRouter {
		override location = 'none';
		override rootURL = '/';
	}
	Router.map(function () {});

	const app = Application.create({
		autoboot: false,
		rootElement: container,
		modules: { './router': { default: Router }, ...modules },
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

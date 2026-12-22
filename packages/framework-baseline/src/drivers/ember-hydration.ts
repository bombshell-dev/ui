import type { Driver } from '../scenario.ts';
import { boot, strictApp } from './ember-application.ts';

/**
 * Server-renders the app with Ember's serialize builder, then boots a second instance that
 * rehydrates that markup in place. Recorded against the `hydration` optional module.
 */
export const driver: Driver = {
	async mount(container, initial) {
		const server = document.createElement('div');
		const rendered = await boot(server, { ...strictApp(initial), renderMode: 'serialize' });
		const html = server.innerHTML;
		await rendered.unmount();
		// Markup arrives as HTML, as it would from a server response.
		container.innerHTML = html;
		return boot(container, { ...strictApp(initial), renderMode: 'rehydrate' });
	},
};

/// <reference types="ember-source/types" />

// ember-source publishes `@ember/*` declarations for app builds that alias the bare specifiers.
// Node loads the dist files directly, so map those paths onto the published declarations.
declare module 'ember-source/@ember/renderer/index.js' {
	export * from '@ember/renderer';
}
declare module 'ember-source/@ember/template-compiler/runtime.js' {
	export * from '@ember/template-compiler/runtime';
}
declare module 'ember-source/@ember/modifier/index.js' {
	export * from '@ember/modifier';
}
declare module 'ember-source/@ember/template/index.js' {
	export * from '@ember/template';
}
declare module 'ember-source/@ember/reactive/collections.js' {
	export * from '@ember/reactive/collections';
}
declare module 'ember-source/@ember/application/index.js' {
	export * from '@ember/application';
	export { default } from '@ember/application';
}
declare module 'ember-source/@ember/routing/router.js' {
	export * from '@ember/routing/router';
	export { default } from '@ember/routing/router';
}
declare module 'ember-source/@ember/runloop/index.js' {
	export * from '@ember/runloop';
}
declare module 'ember-source/@ember/application/instance.js' {
	export { default } from '@ember/application/instance';
}

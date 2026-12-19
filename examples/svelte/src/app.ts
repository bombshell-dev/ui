import './browser-globals.ts';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { compile } from 'svelte/compiler';
import { mount as mountSvelte, unmount, type Component } from 'svelte';
import type { Element } from '@clack/ui';

export type Filter = 'all' | 'active' | 'done';

export interface Task {
	id: number;
	text: string;
	done: boolean;
}

export interface AppProps {
	tasks?: Task[];
	notes?: string;
}

// SPIKE: compile the component on import instead of adding a bundler. The output lands inside this
// package so its `svelte/internal/client` import resolves from the package's node_modules.
const source = readFileSync(new URL('App.svelte', import.meta.url), 'utf8');
const { js } = compile(source, { filename: 'App.svelte', generate: 'client', dev: false });
const outDir = new URL('../.cache/', import.meta.url);
mkdirSync(outDir, { recursive: true });
const outFile = new URL('App.js', outDir);
writeFileSync(outFile, js.code);

/** The Preact example's task list, as a Svelte 5 runes component. */
export const App = ((await import(outFile.href)) as { default: Component<AppProps> }).default;

/* oxlint-disable bombshell-dev/exported-function-async -- mounting is synchronous. */
/** Render the app into `root`; returns a function that unmounts it. */
export function mount(root: Element, props: AppProps = {}): () => void {
	// Svelte's target type is lib.dom's; @clack/ui implements the members it calls.
	const instance = mountSvelte(App, { target: root as unknown as Parameters<typeof mountSvelte>[1]['target'], props });
	return () => void unmount(instance);
}

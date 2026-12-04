import { pathToFileURL } from 'node:url';
import { describe, inject, test } from 'vitest';
import type { WPTConfig } from '../config.ts';
import { runWPTFile } from '../node/isolated.ts';
import type { WPTFileResult } from '../node/run.ts';
import { loadSource, type SourceFile } from '../node/source.ts';
import { matchesName, matchesSource, selectsTest } from './selection.ts';

declare module 'vitest' {
	export interface ProvidedContext {
		wpt: {
			configFile: string;
			sourceRoot: string;
			namePattern?: string;
		};
	}
}

class WPTFailure extends Error {
	constructor(message: string, stack?: string | null) {
		super(message);
		this.name = 'WPTFailure';
		if (stack) {
			this.stack = `${this.name}: ${message}\n${stack}`;
		}
	}
}

/** Execute every upstream variant during collection, then register only selected results. */
export async function registerWPTFile(file: string): Promise<void> {
	const { configFile, sourceRoot, namePattern } = inject('wpt');
	const { default: config } = (await import(configFile)) as { default: WPTConfig };
	const source = decodeURIComponent(
		pathToFileURL(file).href.slice(pathToFileURL(`${sourceRoot}/`).href.length),
	);
	let loadedSource: SourceFile;
	try {
		loadedSource = await loadSource(file, sourceRoot);
	} catch (error) {
		test('WPT harness completion', () => {
			throw error;
		});
		return;
	}
	const expression = namePattern === undefined ? undefined : new RegExp(namePattern);
	const results: WPTFileResult[] = [];
	for (const variant of loadedSource.variants) {
		const result = await runWPTFile({
			file,
			sourceRoot,
			configFile,
			source: loadedSource,
			variant,
			timeout: config.timeout,
		});
		results.push(result);
		const register = (): void => {
			for (const entry of result.tests) {
				if (!selectsTest({ source, name: entry.name }, config)) {
					continue;
				}
				if (expression && !expression.test(entry.name)) {
					continue;
				}
				test(entry.name, () => {
					if (entry.status !== 0) {
						throw new WPTFailure(entry.message || `WPT status ${entry.status}`, entry.stack);
					}
				});
			}
			if (result.status.status !== 0) {
				test('WPT harness completion', () => {
					throw new WPTFailure(result.status.message || 'WPT harness failed', result.status.stack);
				});
			}
		};
		if (loadedSource.variants.length === 1 && variant === '') {
			register();
		} else {
			describe(variant || '(default URL)', register);
		}
	}

	// Exact file selectors can be checked here without executing unrelated files.
	for (const [kind, selectors] of Object.entries({
		include: config.include,
		exclude: config.exclude,
		forceTimeout: config.forceTimeout,
	})) {
		for (const [pattern, cases] of Object.entries(selectors ?? {})) {
			if (
				(results.some((result) => result.status.status !== 0) && kind !== 'forceTimeout') ||
				pattern.includes('*') ||
				!matchesSource(source, pattern) ||
				cases === true
			) {
				continue;
			}
			for (const selector of cases) {
				if (
					!results.some((result) => result.tests.some((entry) => matchesName(entry.name, selector)))
				) {
					test(`WPT configuration: ${kind} case ${String(selector)}`, () => {
						throw new WPTFailure(
							`${kind} case ${String(selector)} in ${source} matched no WPT tests`,
						);
					});
				}
			}
		}
	}
}

import webPlatformTests from './packages/web-platform-tests/knip.json' with { type: 'json' };

export default {
	workspaces: {
		'packages/ui': {
			// Startup fixtures run as child processes, so nothing imports them.
			entry: ['bench/startup/*.mjs'],
		},
		'packages/web-platform-tests': {
			entry: webPlatformTests.entry,
			project: webPlatformTests.project,
		},
	},
};

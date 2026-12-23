/** Real open-source browser apps, each run unmodified from its own entry. Paths are inside the apps dir. */
export const apps = [
	{
		name: 'todomvc-preact',
		repo: 'https://github.com/tastejs/todomvc',
		dir: 'todomvc/examples/preact',
		entry: 'src/index.js',
		html: 'public/index.html',
		jsx: { mode: 'transform', factory: 'h', fragment: 'Fragment' },
	},
	{
		name: 'todomvc-react',
		repo: 'https://github.com/tastejs/todomvc',
		dir: 'todomvc/examples/react',
		entry: 'src/index.js',
		html: 'public/index.html',
		jsx: { mode: 'automatic' },
	},
	{
		name: 'calculator',
		repo: 'https://github.com/ahfarmer/calculator',
		dir: 'calculator',
		// prop-types came in through react-scripts, a dev dependency.
		install: ['prop-types@15'],
		entry: 'src/index.js',
		html: 'public/index.html',
		jsx: { mode: 'transform', factory: 'React.createElement', fragment: 'React.Fragment' },
	},
	{
		// Not an app: react-select's README usage example, mounted with createRoot, as a widely used widget library.
		name: 'react-select',
		repo: null,
		dir: 'react-select-readme',
		entry: 'src/index.js',
		html: 'public/index.html',
		jsx: { mode: 'automatic' },
	},
];

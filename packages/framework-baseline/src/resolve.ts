import { readFileSync } from 'node:fs';

/**
 * Resolves the versions a scheduled CI release installs, staying inside each pinned major.
 * Prints `name@version` specs on stdout and notices on stderr.
 *
 * - `stable`: the newest stable release.
 * - `canary`: the newest prerelease while its line is active (React canary, Vue release
 *   candidates), otherwise the newest stable release. A line is active while it has published
 *   in the last 60 days, unless a stable release of its version or later has shipped since.
 *
 * A newer major is reported, never installed: it can change entry points the driver
 * imports, so moving to it is a deliberate driver change.
 */

const Release = { stable: 'stable', canary: 'canary' } as const;
type Release = (typeof Release)[keyof typeof Release];

/** A prerelease line with no publish in this window is treated as abandoned. */
const ACTIVE_PRERELEASE_DAYS = 60;

/** Frameworks follow the release; tooling always takes its newest stable release. */
const frameworks = [
	'@solidjs/html',
	'@solidjs/web',
	'ember-source',
	'preact',
	'react',
	'solid-js',
	'svelte',
	'vue',
];
const tooling = ['@happy-dom/global-registrator'];
/** Installed at the same version as their key. */
const companions: Readonly<Record<string, string>> = { 'react-dom': 'react' };

class ResolveError extends Error {
	readonly package: string;
	constructor(name: string, reason: string) {
		super(`${name}: ${reason}`);
		this.name = 'ResolveError';
		this.package = name;
	}
}

interface Version {
	raw: string;
	major: number;
	minor: number;
	patch: number;
	prerelease: boolean;
	published: number;
}

function parse(raw: string, published: string): Version | undefined {
	const match = /^(\d+)\.(\d+)\.(\d+)(-.+)?$/.exec(raw);
	if (!match) return undefined;
	return {
		raw,
		major: Number(match[1]),
		minor: Number(match[2]),
		patch: Number(match[3]),
		prerelease: match[4] !== undefined,
		published: Date.parse(published),
	};
}

const byRelease = (a: Version, b: Version): number =>
	a.major - b.major || a.minor - b.minor || a.patch - b.patch;

async function fetchVersions(name: string): Promise<Version[]> {
	const response = await fetch(`https://registry.npmjs.org/${name.replace('/', '%2F')}`);
	if (!response.ok) throw new ResolveError(name, `registry responded ${response.status}`);
	const { time } = (await response.json()) as { time: Record<string, string> };
	return Object.entries(time).flatMap(([raw, published]) => parse(raw, published) ?? []);
}

interface Selection {
	name: string;
	versions: Version[];
	major: number;
	release: Release;
}

const now = Date.now();

function select({ name, versions, major, release }: Selection): Version {
	const line = versions.filter((version) => version.major === major);
	const stable = line
		.filter((version) => !version.prerelease)
		.toSorted(byRelease)
		.at(-1);
	const prerelease = line
		.filter((version) => version.prerelease)
		.toSorted((a, b) => a.published - b.published)
		.at(-1);
	// A prerelease line ends once a stable release of its version or later ships after it
	// (Solid's 2.0 release candidates once 2.0.x was out). Patches to an older line, such as Vue
	// 3.5.x beside 3.6 release candidates, don't end it. React canaries keep the previous minor's
	// number, so the date comparison covers them.
	const active =
		prerelease &&
		now - prerelease.published < ACTIVE_PRERELEASE_DAYS * 24 * 60 * 60 * 1000 &&
		(!stable || prerelease.published > stable.published || byRelease(stable, prerelease) < 0);
	const chosen = release === Release.canary && active ? prerelease : (stable ?? prerelease);
	if (!chosen) throw new ResolveError(name, `no ${major}.x release found`);
	return chosen;
}

const release = process.argv[2];
if (release !== Release.stable && release !== Release.canary) {
	process.stderr.write('usage: node src/resolve.ts <stable|canary>\n');
	process.exit(2);
}

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
	devDependencies: Record<string, string>;
};
const resolved = new Map<string, string>();

await Promise.all(
	[...frameworks, ...tooling].map(async (name) => {
		const pinned = manifest.devDependencies[name];
		const major = Number(/\d+/.exec(pinned ?? '')?.[0]);
		if (Number.isNaN(major)) throw new ResolveError(name, 'no pinned version in package.json');
		const all = await fetchVersions(name);
		const chosen = select({
			name,
			versions: all,
			major,
			release: frameworks.includes(name) ? release : Release.stable,
		});
		resolved.set(name, chosen.raw);

		const newest = all
			.filter((version) => !version.prerelease)
			.toSorted(byRelease)
			.at(-1);
		if (newest && newest.major > major) {
			process.stderr.write(
				`notice: ${name}@${newest.raw} is a newer major than the pinned ${major}.x; port the driver to adopt it\n`,
			);
		}
	}),
);

for (const [name, key] of Object.entries(companions)) resolved.set(name, resolved.get(key)!);

process.stdout.write(
	`${[...resolved]
		.toSorted(([a], [b]) => a.localeCompare(b))
		.map(([name, version]) => `${name}@${version}`)
		.join(' ')}\n`,
);

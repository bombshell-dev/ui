import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { features, frameworks, type DOMFeature, type Framework } from '@bomb.sh/web-platform-tests';

/**
 * Members frameworks are recorded touching that deliberately have no feature profile entry.
 * Each needs a reason; anything else unmapped fails the audit.
 */
const untracked: Readonly<Record<string, string>> = {};

/** Solid and Svelte resolve their server builds without the browser condition. */
const conditions: Partial<Record<Framework, string[]>> = {
	solid: ['--conditions=browser'],
	svelte: ['--conditions=browser'],
};

/**
 * Optional modules with a driver of their own (`drivers/<framework>-<module>.ts`), recorded in
 * addition to the base driver.
 */
const modules: Partial<Record<Framework, string[]>> = {
	ember: ['application', 'classic', 'hydration'],
};

interface Recording {
	framework: Framework;
	module?: string;
	version: string;
	/** `Owner#member access` → count. */
	members: Record<string, number>;
}

interface Report {
	framework: Framework;
	module?: string;
	version: string;
	/** Observed features absent from the framework's profile. */
	missing: DOMFeature[];
	/** Observed members with no feature and no `untracked` reason. */
	unmapped: string[];
	/** Required features the scenario never observed (informational). */
	unobserved: DOMFeature[];
}

const byMember = new Map<string, DOMFeature[]>();
for (const name of Object.keys(features) as DOMFeature[]) {
	const member = name.includes('#') ? name.slice(name.indexOf('#') + 1) : name;
	byMember.set(member, [...(byMember.get(member) ?? []), name]);
}

/** Owners differ between happy-dom prototypes and spec mixins; the interface name only breaks ties. */
function featureFor(owner: string, member: string): DOMFeature | undefined {
	// `classList.add()` and friends fall under the `classList` feature, which covers DOMTokenList.
	if (owner === 'DOMTokenList') return 'Element#classList';
	const candidates = byMember.get(member) ?? [];
	if (candidates.length === 1) return candidates[0];
	const match = candidates.find((name) => name.startsWith(`${owner}#`));
	// Event object fields fall under the event model unless a member has its own feature.
	return match ?? (owner.endsWith('Event') ? 'Event' : undefined);
}

function record(framework: Framework, module?: string): Recording {
	const run = fileURLToPath(new URL('run.ts', import.meta.url));
	const output = execFileSync(
		process.execPath,
		[...(conditions[framework] ?? []), run, framework, ...(module ? [module] : [])],
		{
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'inherit'],
		},
	);
	return JSON.parse(output.trim().split('\n').at(-1)!) as Recording;
}

function audit({ framework, module, version, members }: Recording): Report {
	const { required, optional } = frameworks[framework];
	const profile = new Set<DOMFeature>([...required, ...Object.values(optional).flat()]);
	const observed = new Set<DOMFeature>();
	const unmapped = new Set<string>();
	for (const entry of Object.keys(members)) {
		const qualified = entry.slice(0, entry.indexOf(' '));
		const [owner, member] = qualified.split('#') as [string, string];
		const feature = featureFor(owner, member);
		if (feature) observed.add(feature);
		else if (!(qualified in untracked)) unmapped.add(qualified);
	}
	return {
		framework,
		module,
		version,
		missing: [...observed].filter((name) => !profile.has(name)),
		unmapped: [...unmapped],
		// A module's own features, or the base requirements for the base driver.
		unobserved: [
			...new Set(module ? (optional as Record<string, readonly DOMFeature[]>)[module] : required),
		].filter((name) => !observed.has(name)),
	};
}

const named = process.argv.slice(2).filter((arg) => !arg.startsWith('-')) as Framework[];
const selected = named.length ? named : (Object.keys(frameworks) as Framework[]);
const reports = selected.flatMap((framework) =>
	[undefined, ...(modules[framework] ?? [])].map((module) => audit(record(framework, module))),
);

const label = (report: Report): string =>
	`${report.framework}${report.module ? ` (${report.module})` : ''}@${report.version}`;

function drifted(report: Report): boolean {
	return report.missing.length > 0 || report.unmapped.length > 0;
}

function summary(report: Report): string {
	const lines = [`${label(report)}: ${drifted(report) ? 'drift' : 'ok'}`];
	if (report.missing.length) lines.push(`  missing from profile: ${report.missing.join(', ')}`);
	if (report.unmapped.length) lines.push(`  no feature: ${report.unmapped.join(', ')}`);
	if (report.unobserved.length)
		lines.push(`  not observed (info): ${report.unobserved.join(', ')}`);
	return lines.join('\n');
}

const code = (name: string): string => `\`${name}\``;

function markdown(report: Report): string {
	const lines = [`### ${label(report)}: ${drifted(report) ? 'drift' : 'ok'}`];
	if (report.missing.length)
		lines.push(
			'',
			`Add to the \`${report.framework}\` profile in \`packages/web-platform-tests/src/frameworks/frameworks.ts\`:`,
			...report.missing.map((name) => `- ${code(name)}`),
		);
	if (report.unmapped.length)
		lines.push(
			'',
			'Add a feature in `packages/web-platform-tests/src/frameworks/features.ts`, or an `untracked` reason in `packages/framework-baseline/src/audit.ts`:',
			...report.unmapped.map((name) => `- ${code(name)}`),
		);
	if (report.unobserved.length)
		lines.push(
			'',
			'<details><summary>Not observed (info)</summary>',
			'',
			report.unobserved.map(code).join(', '),
			'',
			'</details>',
		);
	return lines.join('\n');
}

function render(): string {
	if (process.argv.includes('--json')) return `${JSON.stringify(reports, null, '\t')}\n`;
	if (process.argv.includes('--markdown')) {
		// Drift leads so the issue body opens on what needs fixing.
		const ordered = reports.toSorted((a, b) => Number(drifted(b)) - Number(drifted(a)));
		return `${ordered.map(markdown).join('\n\n')}\n`;
	}
	return `${reports.map(summary).join('\n\n')}\n`;
}

process.stdout.write(render());

if (reports.some(drifted)) process.exitCode = 1;

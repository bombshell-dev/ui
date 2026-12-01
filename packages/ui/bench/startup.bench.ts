import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

interface Tier {
	fixture: string;
	/** Peak RSS allowed above the bare Node tier, in MB. */
	rssBudgetMB?: number;
}

// see the readme for what each tier loads
const tiers = {
	node: { fixture: 'node.mjs' },
	tty: { fixture: 'tty.mjs', rssBudgetMB: 18 },
	'@clack/ui import': { fixture: 'ui-import.mjs', rssBudgetMB: 26 },
	'@clack/ui first frame': { fixture: 'ui-frame.mjs', rssBudgetMB: 30 },
	'preact first frame': { fixture: 'preact-frame.mjs', rssBudgetMB: 30 },
} as const satisfies Record<string, Tier>;

type TierName = keyof typeof tiers;

interface Sample {
	wallMs: number;
	readyMs: number;
	maxRssKB: number;
}

test('cold start', { timeout: 300_000 }, async ({ bench }) => {
	const names = Object.keys(tiers) as TierName[];
	const samples = new Map<TierName, Sample[]>(names.map((name) => [name, []]));
	const entries = names.map((name) =>
		bench(name, async () => {
			samples.get(name)!.push(await spawnTier(tiers[name]));
		}),
	);
	await bench.compare(...entries, {
		time: 1,
		iterations: 15,
		warmupTime: 0,
		warmupIterations: 2,
	});

	const baselineKB = median(samples.get('node')!.map((sample) => sample.maxRssKB));
	const rows = names.map((name) => {
		const tierSamples = samples.get(name)!;
		const rssKB = median(tierSamples.map((sample) => sample.maxRssKB));
		return {
			tier: name,
			'wall p50 (ms)': round(median(tierSamples.map((sample) => sample.wallMs))),
			'ready p50 (ms)': round(median(tierSamples.map((sample) => sample.readyMs))),
			'peak RSS (MB)': round(rssKB / 1024),
			'over node (MB)': round((rssKB - baselineKB) / 1024),
		};
	});
	// oxlint-disable-next-line bombshell-dev/no-console-log -- The RSS table is the benchmark's report.
	console.table(rows);

	for (const row of rows) {
		const tier: Tier = tiers[row.tier];
		if (tier.rssBudgetMB === undefined) continue;
		expect
			.soft(row['over node (MB)'], `${row.tier} peak RSS over bare node`)
			.toBeLessThanOrEqual(tier.rssBudgetMB);
	}
});

function spawnTier(tier: Tier): Promise<Sample> {
	const fixture = fileURLToPath(new URL(`./startup/${tier.fixture}`, import.meta.url));
	const start = performance.now();
	const { promise, resolve, reject } = Promise.withResolvers<Sample>();
	execFile(process.execPath, [fixture], (error, stdout, stderr) => {
		if (error) {
			reject(new StartupFixtureError(tier.fixture, stderr || error.message));
			return;
		}
		const wallMs = performance.now() - start;
		resolve({ wallMs, ...(JSON.parse(stdout) as Omit<Sample, 'wallMs'>) });
	});
	return promise;
}

function median(values: number[]): number {
	const sorted = values.toSorted((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

function round(value: number): number {
	return Math.round(value * 10) / 10;
}

class StartupFixtureError extends Error {
	readonly code = 'STARTUP_FIXTURE_FAILED';

	constructor(fixture: string, detail: string) {
		super(`Startup fixture ${fixture} failed. Run \`pnpm build\` first.\n${detail}`);
		this.name = 'StartupFixtureError';
	}
}

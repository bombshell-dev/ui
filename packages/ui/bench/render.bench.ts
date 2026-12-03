import { test } from 'vitest';
import {
	applyWorkload,
	collectGarbage,
	setupUI,
	shapes,
	waitFor,
	workloads,
	type UIWorkloadFixture,
} from './helpers.ts';

// Leave room for 100 inserted components and their text leaves within TTY's
// 3,840-element capacity at the fixture's 80 × 24 viewport.
const nodeCounts = [100, 500, 1_000, 1_500] as const;
const benchmarkOptions = {
	time: 300,
	iterations: 10,
	warmupTime: 50,
	warmupIterations: 2,
};
const cases = nodeCounts.flatMap((nodeCount) =>
	shapes.map((shape) => ({ name: `${shape} (${nodeCount})`, nodeCount, shape })),
);

test('initial render', { timeout: 300_000 }, async ({ bench }) => {
	const entries = cases.map((benchmarkCase) => {
		let fixture: UIWorkloadFixture;
		return bench(
			benchmarkCase.name,
			{
				async beforeEach() {
					fixture = await setupUI(benchmarkCase.nodeCount, benchmarkCase.shape);
					collectGarbage();
				},
				async afterEach() {
					await fixture.close();
				},
			},
			async () => fixture.start(),
		);
	});
	await bench.compare(...entries, benchmarkOptions);
});

// bump timeout for CI as it runs slower and hits Vitest's default timeout in the CodSpeed runner
test.for(workloads)('%s', { timeout: 300_000 }, async (workload, { bench }) => {
	const entries = cases.map((benchmarkCase) => {
		let fixture: UIWorkloadFixture;
		let iteration = 0;
		return bench(
			benchmarkCase.name,
			{
				async beforeEach() {
					fixture = await setupUI(benchmarkCase.nodeCount, benchmarkCase.shape);
					await fixture.start();
					iteration = 0;
					collectGarbage();
				},
				async afterEach() {
					await fixture.close();
				},
			},
			async () => {
				const writeCount = fixture.completedWrites();
				applyWorkload({ fixture, workload, iteration: iteration++ });
				await waitFor(() => fixture.completedWrites() > writeCount);
			},
		);
	});
	await bench.compare(...entries, benchmarkOptions);
});

/** Print this process's startup sample for the parent benchmark to parse. */
export function report() {
	process.stdout.write(
		`${JSON.stringify({ readyMs: performance.now(), maxRssKB: process.resourceUsage().maxRSS })}\n`,
	);
}

#!/usr/bin/env bash
# Clones each app (sparse) into .apps and installs its runtime dependencies, plus esbuild for build.mjs.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p .apps/tools
(cd .apps/tools && { [ -f package.json ] || npm init -y >/dev/null; } && npm i -s esbuild)
node --input-type=module -e "
const { apps } = await import('./apps.mjs');
for (const a of apps) console.log(a.repo ?? '-', a.dir, (a.install ?? []).join(','));
" | while read -r repo dir extra; do
	if [ "$repo" = "-" ]; then
		mkdir -p ".apps/$dir" && cp -R "local/$dir/." ".apps/$dir/"
	else
		name=$(basename "$repo" .git)
		[ -d ".apps/$name" ] || git clone -q --depth 1 --filter=blob:none --sparse "$repo" ".apps/$name"
		sub=${dir#"$name"/}
		if [ "$sub" != "$dir" ]; then (cd ".apps/$name" && git sparse-checkout add "$sub" </dev/null); else (cd ".apps/$name" && git sparse-checkout disable); fi
	fi
	(cd ".apps/$dir" && npm install --omit=dev --ignore-scripts --no-audit --no-fund -s </dev/null)
	if [ -n "${extra:-}" ]; then (cd ".apps/$dir" && npm install --no-save --ignore-scripts --no-audit --no-fund -s ${extra//,/ } </dev/null); fi
done

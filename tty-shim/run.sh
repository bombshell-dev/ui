#!/bin/sh
# Runs tty's layout-facing tests against the Zena engine through the shim, then sorts the failures. TTY is a checkout
# of tty's nmoo/spike/display-block branch, whose term.ts an import map swaps for this one.
set -eu
D=$(cd "$(dirname "$0")" && pwd -P)
TTY=$(cd "${TTY:?set TTY to a tty checkout}" && pwd -P)
cd "$D"
CONFIG=deno.local.json
sed "s|\"imports\": {|\"imports\": { \"file://$TTY/term.ts\": \"./term.ts\",|" deno.json > "$CONFIG"
for f in block term border clip coverage hyperlink underline; do
  : > "out-$f.txt"
  [ -f "$TTY/test/$f.test.ts" ] || continue
  deno test -A --no-lock --no-check --config "$CONFIG" "$TTY/test/$f.test.ts" > "out-$f.txt" 2>&1 &
done
wait
python3 triage.py

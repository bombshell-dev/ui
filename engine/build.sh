#!/bin/sh
# Builds the merged engine (ui/engine/main.zena) with @bomb.sh/css's wasm-opt pipeline. Zena resolves imports only
# inside the working directory, so the compile runs from the spike root.
set -e
cd "$(dirname "$0")/../.."
ZENA=${ZENA:-$(command -v zena)}
BIN=css/node_modules/.bin
OUT=ui/engine/build
FEATURES="--enable-exception-handling --enable-simd --enable-tail-call --enable-gc --enable-reference-types --enable-bulk-memory --enable-sign-ext --enable-mutable-globals --enable-nontrapping-float-to-int"
CLOSED="--low-memory-unused --closed-world --gufa-optimizing --one-caller-inline-max-function-size=200"
mkdir -p "$OUT"
"$ZENA" -g -O 1 build ui/engine/main.zena -o "$OUT/engine.zena.wasm" --target core
"$BIN/wasm-opt" "$OUT/engine.zena.wasm" -g $FEATURES --enable-multivalue --remove-exports "--pass-arg=remove-exports@\$string*,__zena_exception" -o "$OUT/engine.exports.wasm"
node ui/engine/eval-start.mjs "$BIN" "$OUT/engine.exports.wasm" "$OUT/engine.start.wasm" $FEATURES --enable-multivalue
"$BIN/wasm-opt" "$OUT/engine.start.wasm" $FEATURES --enable-multivalue $CLOSED --skip-pass=memory-packing --always-inline-max-function-size=5 -Oz --converge --precompute-propagate --simplify-locals-nostructure -Oz --converge -o "$OUT/engine.wasm"
for f in engine.zena.wasm engine.wasm; do
  printf '%s %s bytes, brotli -11 %s\n' "$f" "$(wc -c < "$OUT/$f" | tr -d ' ')" "$(brotli -q 11 -c "$OUT/$f" | wc -c | tr -d ' ')"
done
node ui/engine/host.mjs

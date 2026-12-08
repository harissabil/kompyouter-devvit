#!/bin/sh
set -e
cd "$(dirname "$0")/.."
kompyouter="$(cd "${1:-../../kompyouter-daily}" && pwd)"
build="$kompyouter/app/webApp/build/dist/wasmJs/productionExecutable"
git -C "$kompyouter" log -1 --format='Built from Kompyouter reddit-daily %h (%cs)' > game-build.txt
rm -f public/game/*.wasm public/game/*.wasm.gz public/game/webApp*.js
script="webApp.$(md5sum "$build"/webApp.js | cut -c1-12).js"
cp "$build"/webApp.js "public/game/$script"
sed -i "s#src=\"webApp[^\"]*\.js\"#src=\"$script\"#" public/game/index.html
for open in bugs replay; do
  sed "s#<script src=\"flag.js\"></script>#<script src=\"open-$open.js\"></script>&#" public/game/index.html > "public/game/$open.html"
done
for wasm in "$build"/*.wasm; do gzip -9 -c "$wasm" > "public/game/$(basename "$wasm").gz"; done
rm -rf public/game/composeResources
cp -r "$build"/composeResources public/game/
rm -f public/game/composeResources/*/font/eb_garamond_italic.ttf
cd public/game
{
  printf '['
  first=1
  for file in *.wasm.gz webApp*.js; do
    [ $first = 1 ] || printf ','
    first=0
    plain="$build/${file%.gz}"
    [ -f "$plain" ] || plain="$file"
    printf '{"path":"game/%s","size":%s,"plain":%s}' "$file" "$(wc -c < "$file" | tr -d ' ')" "$(wc -c < "$plain" | tr -d ' ')"
  done
  printf ']\n'
} > files.json
cat files.json

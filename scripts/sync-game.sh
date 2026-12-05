#!/bin/sh
set -e
build=../../kompyouter-daily/app/webApp/build/dist/wasmJs/productionExecutable
cd "$(dirname "$0")/.."
rm -f public/game/*.wasm public/game/webApp.js
cp "$build"/*.wasm "$build"/webApp.js public/game/
rm -rf public/game/composeResources
cp -r "$build"/composeResources public/game/
cd public/game
printf '[%s]\n' "$(ls *.wasm webApp.js | sed 's/.*/"game\/&"/' | paste -sd, -)" > files.json
cat files.json

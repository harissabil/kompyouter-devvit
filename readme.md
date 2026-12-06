# Kompyouter Daily Boot

Kompyouter's daily mode for Reddit: a port of [Kompyouter](https://kompyouter.dev) to a Devvit Web app. Each day one post runs five portrait microgames, one per district, with a shared leaderboard, a repair meter, cards and community bugs.

The games themselves are Kompyouter's Kotlin/Wasm build. This repo holds the Reddit side: the feed card (`public/splash.html`), the result and community screens around the game (`public/game/index.html`, `src/client`), and the server (`src/server`, Devvit Redis, scheduler, comments).

## Building the game

The Wasm comes from the `reddit-daily` branch of [harissabil/Kompyouter](https://github.com/harissabil/Kompyouter). The commit the current build came from is in `game-build.txt`.

1. Check out `reddit-daily` next to this repo, so the layout is `kompyouter-daily/` beside `kompyouter-devvit/app/` (`scripts/sync-game.sh` expects `../../kompyouter-daily`).
2. In the Kompyouter checkout: `./gradlew :app:webApp:wasmJsBrowserDistribution`
3. Here: `sh scripts/sync-game.sh`. It copies `webApp.js` under a content-hashed name into `public/game/`, gzips the `.wasm` files to `public/game/*.wasm.gz`, copies `composeResources`, writes `public/game/files.json` (for the loading bar and preload), generates `public/game/bugs.html` (the game page opened on the Bugs screen), and records the source commit in `game-build.txt`.

The built game files are not committed; run the two steps above after cloning.

## Running

Needs Node 22+ and a Reddit developer account (`npx devvit login`).

- `npm run build`: builds the client and server.
- `npm run playtest`: builds, uploads and installs on the dev subreddit from `devvit.json`, rebuilding on change.
- `npx devvit upload`: uploads a new version without the watcher.
- Tests: `node --experimental-strip-types --test src/server/*.test.ts`, `npx tsc --build`, `npx biome check src`.

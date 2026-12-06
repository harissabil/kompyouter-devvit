# Kompyouter Daily Boot

Kompyouter's daily mode for Reddit. It is a port of [Kompyouter](https://kompyouter.dev), a game where you play the parts of a computer.

Every day a new post runs five tiny games, one per district, and they get faster as you go. Players share a leaderboard, fix the district Glitch broke, collect cards, and plant and vote on bugs.

## What is where

- `public/splash.html` is the card in the feed.
- `public/game/` is the game, built from Kompyouter's Kotlin code.
- `src/client` runs the screens around the game.
- `src/server` keeps scores, streaks and bugs in Devvit Redis and posts each day's boot.

## Build the game

The game comes from the `reddit-daily` branch of [harissabil/Kompyouter](https://github.com/harissabil/Kompyouter). `game-build.txt` names the commit of the current build.

1. Clone Kompyouter and switch to `reddit-daily`.
2. In that folder run `./gradlew :app:webApp:wasmJsBrowserDistribution`.
3. In this repo run `sh scripts/sync-game.sh path/to/Kompyouter`. It copies the build into `public/game` and updates `game-build.txt`.

## Playtest

You need Node 22 or newer and a Reddit developer account.

1. `npm install`
2. `npx devvit login`
3. `npm run playtest` uploads the app to the test subreddit in `devvit.json` and reloads on every change.

Tests: `node --experimental-strip-types --test src/server/*.test.ts`

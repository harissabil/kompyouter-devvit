# Kompyouter Daily Boot

A daily game on Reddit where you play the parts of a computer. It is the Reddit version of [Kompyouter](https://kompyouter.dev).

Play it on [r/kompyouter](https://www.reddit.com/r/kompyouter/).

## How it works

Every day at 00:00 UTC a new boot goes up. It is five tiny games, one from each part of the computer, and they get faster as you go. Everyone gets the same run.

- Glitch breaks one part of the computer each day, and every win there helps repair it.
- Your score goes on the leaderboard, and you can post it as a comment.
- Each day teaches one concept and adds a card to your collection.
- You can plant a bug in a short program. The bug with the most votes becomes tomorrow's bonus game.

## What is where

- `public/splash.html` is the card in the feed.
- `public/game/` is the game, built from Kompyouter's Kotlin code.
- `src/client` runs the screens around the game.
- `src/server` keeps scores, streaks, cards and bugs in Devvit Redis and posts each day's boot.

## Build the game

The game comes from the `reddit-daily` branch of [harissabil/Kompyouter](https://github.com/harissabil/Kompyouter). `game-build.txt` names the commit of the current build.

1. Clone Kompyouter and switch to `reddit-daily`.
2. In that folder run `./gradlew :app:webApp:wasmJsBrowserDistribution`.
3. In this repo run `sh scripts/sync-game.sh path/to/Kompyouter`. It copies the build into `public/game`.

## Run it yourself

You need Node 22 or newer and a Reddit developer account.

1. `npm install`
2. `npx devvit login`
3. Put your own test subreddit in `devvit.json`, then run `npm run playtest`.

Tests: `npm test`

## License

MIT. Parts from Reddit's Devvit template are under BSD-3-Clause. See [LICENSE](LICENSE).

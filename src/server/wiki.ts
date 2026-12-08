import {context, reddit} from '@devvit/web/server'

export const PRIVACY = `# Kompyouter Daily Boot: Privacy

The game keeps only what it needs to run the daily boot. Everything is stored in the app's own storage on Reddit's Devvit platform.

## What the game stores

- Your Reddit user ID and username, so the leaderboard can show your name.
- Each day's counted run: your score and which of the five games you won.
- Your streak, your best score and the cards you collected.
- Which games you have played before, so their hints show only the first time.
- Whether you turned the sound off.
- The bugs you plant, the bug you vote for, and whether you found the bonus bug.
- Daily totals, such as how many players won each game and how much of a district was repaired.

## What it does not do

The game does not ask for your email, location or contacts. It has no ads, no tracking and no other services. Nothing is sold or shared.

## Comments

The game posts a comment for you only when you press Comment my score. It starts with your username.

## Deleting your data

Message the moderators of r/kompyouter and we will delete what the game stores about you.
`

export async function writePrivacy(): Promise<void> {
  const subredditName = context.subredditName
  const page = 'privacy'
  const pages = await reddit.getWikiPages(subredditName)
  if (pages.includes(page))
    await reddit.updateWikiPage({subredditName, page, content: PRIVACY})
  else await reddit.createWikiPage({subredditName, page, content: PRIVACY})
}

import {context, reddit, type WikiPagePermissionLevel} from '@devvit/web/server'

export const TERMS = `# Kompyouter Daily Boot: Terms

Kompyouter Daily Boot is a free game that runs inside Reddit posts in r/kompyouter.

- Play it for fun. There are no purchases, prizes or ads.
- Follow Reddit's Content Policy and the rules of r/kompyouter, also in the comments you post.
- Moderators may remove scores or comments that break the rules.
- The game comes as it is, with no warranty. It may change, pause or stop at any time.
- Reddit's User Agreement still applies while you play.

Questions? Message the moderators of r/kompyouter.
`

export const PRIVACY = `# Kompyouter Daily Boot: Privacy

The game keeps only what it needs to run the daily boot. Everything is stored in the app's own storage on Reddit's Devvit platform.

## What the game stores

- Your Reddit user ID and username, so the leaderboard can show your name.
- Each day's counted run: your score and which of the five games you won.
- Your streak, your best score and the cards you collected.
- The bugs you plant, the bug you vote for, and whether you found the bonus bug.
- Daily totals, such as how many players won each game and how much of a district was repaired.

## What it does not do

The game does not ask for your email, location or contacts. It has no ads, no tracking and no other services. Nothing is sold or shared.

## Comments

The game posts a comment for you only when you press Comment my score.

## Logs

While the game is being tested, the app's server logs may record your Reddit user ID, your score and how long the game took to load.

## Deleting your data

Message the moderators of r/kompyouter and we will delete what the game stores about you.
`

const MODS_EDIT_EVERYONE_READS = 1 as WikiPagePermissionLevel

async function writePage(page: string, content: string): Promise<void> {
  const subredditName = context.subredditName
  const pages = await reddit.getWikiPages(subredditName)
  if (pages.includes(page))
    await reddit.updateWikiPage({subredditName, page, content})
  else await reddit.createWikiPage({subredditName, page, content})
  await reddit.updateWikiPageSettings({
    subredditName,
    page,
    listed: true,
    permLevel: MODS_EDIT_EVERYONE_READS,
  })
}

export async function writeWiki(): Promise<void> {
  const subreddit = await reddit.getCurrentSubreddit()
  await subreddit.updateSettings({wikiEnabled: true})
  await writePage('terms', TERMS)
  await writePage('privacy', PRIVACY)
}

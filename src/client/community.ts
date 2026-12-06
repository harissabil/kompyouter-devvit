import type {
  Bonus,
  BugPlant,
  Bugs,
  Candidate,
  FoundRsp,
  PlantRsp,
  VoteRsp,
} from '../shared/api.ts'
import {byId, element, getJson} from './common.ts'

type BugToken = {text: string; slot?: number}
type BugLine = {indent: number; tokens: BugToken[]}
type BugChip = {slot: number; pieces: string[]}
type BugProgram = {lines: BugLine[]; chips: BugChip[]}
type Mark = {kind: 'tap' | 'picked' | 'bug'; text?: string; was?: string}
type Planting = {
  program: number
  chip: number | null
  piece: number | null
  sent: boolean
}

let catalog: BugProgram[] = []
let bugs: Bugs = {candidates: [], voted: null, planted: false}
let bonus: Bonus | null = null
let planting: Planting = {program: 0, chip: null, piece: null, sent: false}
let show: (layer: string) => void = () => {}

function original(program: BugProgram, slot: number): string {
  for (const line of program.lines)
    for (const token of line.tokens) if (token.slot === slot) return token.text
  return ''
}

function bugMark(plant: BugPlant): {program: BugProgram; mark: Mark} | null {
  const program = catalog[plant.program]
  const piece = program?.chips.find(chip => chip.slot === plant.chip)?.pieces[
    plant.piece
  ]
  if (!program || piece === undefined) return null
  return {
    program,
    mark: {kind: 'bug', text: piece, was: original(program, plant.chip)},
  }
}

function codeBlock(
  program: BugProgram,
  marks: Map<number, Mark>,
  onChip?: (slot: number) => void,
): HTMLElement {
  const block = element('div', 'code')
  program.lines.forEach((line, index) => {
    if (index > 0) block.append('\n')
    block.append('    '.repeat(line.indent))
    for (const token of line.tokens) {
      const slot = token.slot
      const mark = slot === undefined ? undefined : marks.get(slot)
      if (slot === undefined || mark === undefined) {
        block.append(token.text)
        continue
      }
      const chip = element(
        'span',
        `chip ${mark.kind}`,
        mark.text ?? token.text.trim(),
      )
      if (mark.kind !== 'bug' && onChip)
        chip.addEventListener('click', () => onChip(slot))
      block.append(chip)
      if (mark.was) block.append(element('span', 'was', mark.was.trim()))
    }
  })
  return block
}

export function bonusLabel(): string | null {
  return bonus && !bonus.done && bugMark(bonus.plant) ? 'Bonus bug!' : null
}

function candidateCard(candidate: Candidate): HTMLElement | null {
  const marked = bugMark(candidate.plant)
  if (!marked) return null
  const mine = bugs.voted === candidate.id
  const card = element('div', mine ? 'candidate mine' : 'candidate')
  const code = codeBlock(
    marked.program,
    new Map([[candidate.plant.chip, marked.mark]]),
  )
  code.prepend(element('div', 'planter', `bug by u/${candidate.name}`))
  const vote = element(
    'div',
    `vote${mine ? ' on' : ''}${bugs.voted ? ' locked' : ''}`,
  )
  vote.append(
    element('span', 'arrow'),
    element('span', 'count', `${candidate.votes}`),
  )
  vote.addEventListener('click', async () => {
    if (bugs.voted) return
    bugs = (await getJson<VoteRsp>('/api/bug/vote', {id: candidate.id})).bugs
    showBugs()
  })
  card.append(code, vote)
  return card
}

export function showBugs(): void {
  const playable = bonus !== null && bugMark(bonus.plant) !== null
  byId('bonus').classList.toggle('hidden', !playable)
  if (bonus && playable) {
    byId('bonus-by').textContent = `Bonus bug by u/${bonus.name}`
    const tally =
      bonus.played > 0
        ? `found by ${bonus.found} of ${bonus.played}`
        : 'nobody has tried it yet'
    byId('bonus-found').textContent = bonus.done
      ? `You tried it · ${tally}`
      : `Not scored · ${tally}`
    byId('play-bonus').classList.toggle('hidden', bonus.done)
  }
  const cards = bugs.candidates.flatMap(candidate => {
    const card = candidateCard(candidate)
    return card ? [card] : []
  })
  byId('vote-caption').textContent =
    cards.length === 0
      ? 'No bugs to vote on yet. Plant the first one!'
      : bugs.voted
        ? 'Thanks for voting. The winner runs tomorrow.'
        : "Upvote tomorrow's bonus bug. One vote a day."
  byId('candidates').replaceChildren(...cards)
  const plant = byId('open-plant')
  plant.textContent = bugs.planted ? 'You planted a bug today' : 'Plant a bug'
  plant.classList.toggle('done', bugs.planted)
  show('bugs')
}

function showPlant(): void {
  const program = catalog[planting.program]
  if (!program) return
  const marks = new Map<number, Mark>(
    program.chips.map(chip => [chip.slot, {kind: 'tap'}]),
  )
  const chosen = program.chips.find(chip => chip.slot === planting.chip)
  if (chosen) {
    const piece =
      planting.piece === null ? undefined : chosen.pieces[planting.piece]
    marks.set(
      chosen.slot,
      piece === undefined
        ? {kind: 'picked'}
        : {kind: 'bug', text: piece, was: original(program, chosen.slot)},
    )
  }
  byId('plant-step').textContent = planting.sent
    ? "Planted! It's up for a vote tomorrow."
    : !chosen
      ? 'Tap a chip to break it.'
      : planting.piece === null
        ? 'Pick the wrong piece.'
        : 'Plant it, or pick again.'
  byId('plant-code').replaceWith(
    Object.assign(
      codeBlock(
        program,
        marks,
        planting.sent
          ? undefined
          : slot => {
              planting = {...planting, chip: slot, piece: null}
              showPlant()
            },
      ),
      {id: 'plant-code'},
    ),
  )
  byId('plant-pieces').replaceChildren(
    ...(planting.sent || !chosen
      ? []
      : chosen.pieces.map((piece, index) => {
          const button = element(
            'span',
            index === planting.piece ? 'button cream picked' : 'button cream',
            piece.trim(),
          )
          button.addEventListener('click', () => {
            planting = {...planting, piece: index}
            showPlant()
          })
          return button
        })),
  )
  byId('plant-other').classList.toggle('hidden', planting.sent)
  byId('plant-send').classList.toggle(
    'hidden',
    planting.sent || planting.piece === null,
  )
  show('plant')
}

export function setCommunity(
  catalogJson: string,
  day: number,
  today: {bugs: Bugs; bonus: Bonus | null},
  showLayer: (layer: string) => void,
): void {
  catalog = JSON.parse(catalogJson) as BugProgram[]
  bugs = today.bugs
  bonus = today.bonus
  show = showLayer
  planting = {
    program: day % Math.max(catalog.length, 1),
    chip: null,
    piece: null,
    sent: false,
  }
}

export async function bonusFinished(won: boolean): Promise<void> {
  bonus = (await getJson<FoundRsp>('/api/bug/found', {won})).bonus
  showBugs()
}

byId('open-plant').addEventListener('click', () => {
  if (!bugs.planted) showPlant()
})
byId('close-plant').addEventListener('click', showBugs)
byId('plant-other').addEventListener('click', () => {
  planting = {
    ...planting,
    program: (planting.program + 1) % catalog.length,
    chip: null,
    piece: null,
  }
  showPlant()
})
byId('plant-send').addEventListener('click', async () => {
  if (planting.chip === null || planting.piece === null || planting.sent) return
  const plant: BugPlant = {
    program: planting.program,
    chip: planting.chip,
    piece: planting.piece,
  }
  const result = await getJson<PlantRsp>('/api/bug/plant', {plant})
  bugs = {...bugs, planted: bugs.planted || result.planted}
  planting = {...planting, sent: result.planted}
  showPlant()
})

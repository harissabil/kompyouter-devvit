import {once} from 'node:events'
import type {IncomingMessage, ServerResponse} from 'node:http'
import type {
  PartialJsonValue,
  TriggerResponse,
  UiResponse,
} from '@devvit/web/shared'
import {
  type Board,
  type CommentRsp,
  Endpoint,
  EndpointMethod,
  type ErrorRsp,
  type FoundRsp,
  type PlantRsp,
  type RunReq,
  type RunRsp,
  type Today,
  type VoteRsp,
} from '../shared/api.ts'
import {foundBug, plantBug, seedTestBugs, voteBug} from './bugs.ts'
import {utcDay} from './calendar.ts'
import {commentScore} from './comments.ts'
import {board, resetRun, submitRun, today} from './daily.ts'
import {postLive, postToday, tidyLive, unpinDaily} from './posts.ts'
import {cycleTestBreak, cycleTestGame} from './repair.ts'

type AnyRsp =
  | Today
  | RunRsp
  | Board
  | CommentRsp
  | PlantRsp
  | VoteRsp
  | FoundRsp
  | UiResponse
  | TriggerResponse
  | ErrorRsp

export async function onReq(
  reqMsg: IncomingMessage,
  rspMsg: ServerResponse,
): Promise<void> {
  try {
    await route(reqMsg, rspMsg)
  } catch (err) {
    const msg = `server error; ${err instanceof Error ? err.stack : err}`
    console.error(msg)
    writeJson<ErrorRsp>(500, {error: msg, status: 500}, rspMsg)
  }
}

async function route(
  reqMsg: IncomingMessage,
  rspMsg: ServerResponse,
): Promise<void> {
  const endpoint = reqMsg.url?.slice(1) as Endpoint
  const method = EndpointMethod[endpoint]

  let rsp: AnyRsp
  if (method !== reqMsg.method) {
    rsp = {error: 'not found', status: 404}
  } else {
    switch (endpoint) {
      case Endpoint.Today:
        rsp = await today()
        break
      case Endpoint.Run:
        rsp = await submitRun(await readJson<RunReq>(reqMsg))
        break
      case Endpoint.Log: {
        const report = await readJson<{page: string; text: string}>(reqMsg)
        console.error(`[client] ${report.page} ${report.text}`)
        rsp = {}
        break
      }
      case Endpoint.Comment:
        rsp = await commentScore()
        break
      case Endpoint.Plant:
        rsp = await plantBug(
          utcDay(),
          (await readJson<{plant: unknown}>(reqMsg)).plant,
        )
        break
      case Endpoint.Vote:
        rsp = await voteBug(
          utcDay(),
          (await readJson<{id: unknown}>(reqMsg)).id,
        )
        break
      case Endpoint.Found:
        rsp = await foundBug(
          utcDay(),
          (await readJson<{won: unknown}>(reqMsg)).won,
        )
        break
      case Endpoint.Board:
        rsp = await board()
        break
      case Endpoint.OnMenuTestGame:
        rsp = {showToast: {text: await cycleTestGame(), appearance: 'success'}}
        break
      case Endpoint.OnMenuLivePost: {
        const live = await postLive()
        rsp = {
          showToast: {
            text: live.created
              ? 'The always-today Daily Boot is posted and pinned.'
              : 'The always-today Daily Boot is already up.',
            appearance: 'success',
          },
          navigateTo: live.url,
        }
        break
      }
      case Endpoint.OnMenuTestBonus:
        rsp = {
          showToast: {
            text: await seedTestBugs(utcDay()),
            appearance: 'success',
          },
        }
        break
      case Endpoint.OnMenuTestTwist:
        rsp = {
          showToast: {
            text: await cycleTestBreak(utcDay()),
            appearance: 'success',
          },
        }
        break
      case Endpoint.OnMenuResetRun:
        await resetRun()
        rsp = {
          showToast: {text: "Today's run was reset.", appearance: 'success'},
        }
        break
      case Endpoint.OnMenuNewPost:
        rsp = await routeMenuNewPost()
        break
      case Endpoint.DailyPostTask:
        await postToday()
        rsp = {}
        break
      case Endpoint.OnAppInstall:
        rsp = await routeAppInstall()
        break
      case Endpoint.OnAppUpgrade: {
        const removed = await tidyLive()
        const unpinned = await unpinDaily()
        console.log(
          `[tidy] removed ${removed.join(',') || 'nothing'}, unpinned ${unpinned.join(',') || 'nothing'}`,
        )
        rsp = {}
        break
      }
      default:
        endpoint satisfies never
        rsp = {error: 'not found', status: 404}
        break
    }
  }

  writeJson<PartialJsonValue>('status' in rsp ? rsp.status : 200, rsp, rspMsg)
}

async function routeMenuNewPost(): Promise<UiResponse> {
  const post = await postToday()
  return {
    showToast: {
      text: post.created
        ? "Today's Daily Boot is posted."
        : "Today's Daily Boot is already up.",
      appearance: 'success',
    },
    navigateTo: post.url,
  }
}

async function routeAppInstall(): Promise<TriggerResponse> {
  await postToday()
  return {}
}

async function readJson<T>(reqMsg: IncomingMessage): Promise<T> {
  const chunks: Uint8Array[] = []
  reqMsg.on('data', chunk => chunks.push(chunk))
  await once(reqMsg, 'end')
  return JSON.parse(`${Buffer.concat(chunks)}`)
}

function writeJson<T extends PartialJsonValue>(
  status: number,
  json: Readonly<T>,
  rsp: ServerResponse,
): void {
  const body = JSON.stringify(json)
  const len = Buffer.byteLength(body)
  rsp.writeHead(status, {
    'Content-Length': len,
    'Content-Type': 'application/json',
  })
  rsp.end(body)
}

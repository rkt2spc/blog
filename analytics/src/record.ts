import { isbot } from 'isbot'
import { BLOG_URL, hasPage } from './blog.ts'
import { isSkipped } from './skip.ts'
import { parseSource } from './source.ts'
import { parseUserAgent } from './userAgent.ts'
import { getVisitor } from './visitor.ts'

const MAX_BODY_BYTES = 2000

type IncomingRequest = Request<unknown, IncomingRequestCfProperties>

/** Handles `POST /api/view`, which the blog sends each time someone opens a page. */
export async function recordView(request: IncomingRequest, env: Env, ctx: ExecutionContext) {
  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'POST' } })
  }

  if (request.headers.get('origin') !== BLOG_URL.origin) {
    return new Response(null, { status: 403 })
  }

  const view = await readView(request)
  if (!view) {
    return new Response(null, { status: 400 })
  }

  if (await shouldCount(request, env)) {
    ctx.waitUntil(saveView(request, env, view))
  }

  return new Response(null, { status: 204 })
}

type View = { path: string; source: string }

async function readView(request: IncomingRequest): Promise<View | undefined> {
  const size = Number(request.headers.get('content-length') ?? Infinity)
  if (size > MAX_BODY_BYTES) return

  const view = await request.json<Partial<View>>().catch(() => null)
  if (typeof view?.path !== 'string' || typeof view.source !== 'string') return

  // Not a path if this changes it, for example because of a host or a query
  if (URL.parse(view.path, BLOG_URL)?.pathname !== view.path) return

  return { path: view.path, source: view.source }
}

async function shouldCount(request: IncomingRequest, env: Env) {
  const userAgent = request.headers.get('user-agent')
  if (!userAgent || isbot(userAgent) || isSkipped(request)) return false

  const ip = request.headers.get('cf-connecting-ip')
  const { success } = await env.RATE_LIMIT.limit({ key: `view ${ip}` })
  return success
}

async function saveView(request: IncomingRequest, env: Env, view: View) {
  try {
    // Anyone can send anything, and the dashboard is public, so it only lists pages that exist
    if (!(await hasPage(view.path, env))) return

    const { browser, os, device } = parseUserAgent(request.headers.get('user-agent') ?? '')

    await env.DB.prepare(
      `INSERT INTO views (time, path, source, country, browser, os, device, visitor)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        Math.floor(Date.now() / 1000),
        view.path,
        parseSource(view.source, BLOG_URL.host),
        request.cf?.country ?? '',
        browser,
        os,
        device,
        await getVisitor(request, env.DB)
      )
      .run()
  } catch (error) {
    console.error({ message: 'Could not save a page view', path: view.path, error: String(error) })
  }
}

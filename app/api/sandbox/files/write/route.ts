import { NextResponse } from 'next/server'
import { resolveSession, httpErrorResponse } from '@/lib/sandbox/authz'
import { connectSandbox, writeRepoFile } from '@/lib/sandbox/ops'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      sessionId?: string
      path?: string
      content?: string
    }
    if (!body.sessionId) {
      return NextResponse.json({ error: 'sessionId required' }, { status: 400 })
    }
    if (!body.path) {
      return NextResponse.json({ error: 'path required' }, { status: 400 })
    }
    if (typeof body.content !== 'string') {
      return NextResponse.json({ error: 'content must be a string' }, { status: 400 })
    }
    const { sandboxId } = await resolveSession(body.sessionId)
    const sbx = await connectSandbox(sandboxId)
    await writeRepoFile(sbx, body.path, body.content)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return httpErrorResponse(e)
  }
}

import { NextResponse } from 'next/server'
import { resolveSession, httpErrorResponse } from '@/lib/sandbox/authz'
import { connectSandbox, listRepoFiles } from '@/lib/sandbox/ops'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { sessionId?: string }
    if (!body.sessionId) {
      return NextResponse.json({ error: 'sessionId required' }, { status: 400 })
    }
    const { sandboxId } = await resolveSession(body.sessionId)
    const sbx = await connectSandbox(sandboxId)
    const files = await listRepoFiles(sbx)
    return NextResponse.json({ files })
  } catch (e) {
    return httpErrorResponse(e)
  }
}

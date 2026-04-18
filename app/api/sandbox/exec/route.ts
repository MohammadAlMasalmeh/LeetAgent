import { NextResponse } from 'next/server'
import { CommandExitError } from 'e2b'
import { resolveSession, httpErrorResponse } from '@/lib/sandbox/authz'
import { connectSandbox, SANDBOX_REPO_DIR } from '@/lib/sandbox/ops'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  let body: { sessionId?: string; cmd?: string; cwd?: string }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  if (!body.sessionId) {
    return NextResponse.json({ error: 'sessionId required' }, { status: 400 })
  }
  if (typeof body.cmd !== 'string' || !body.cmd.trim()) {
    return NextResponse.json({ error: 'cmd required' }, { status: 400 })
  }

  let sandboxId: string
  try {
    ;({ sandboxId } = await resolveSession(body.sessionId))
  } catch (e) {
    return httpErrorResponse(e)
  }

  const cmd = body.cmd
  const cwd = body.cwd && typeof body.cwd === 'string' ? body.cwd : SANDBOX_REPO_DIR

  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false
      const send = (obj: unknown) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(JSON.stringify(obj) + '\n'))
        } catch {
          /* controller already closed */
        }
      }
      try {
        const sbx = await connectSandbox(sandboxId)
        try {
          const result = await sbx.commands.run(cmd, {
            cwd,
            timeoutMs: 300_000,
            onStdout: (d: string) => send({ type: 'stdout', data: d }),
            onStderr: (d: string) => send({ type: 'stderr', data: d }),
          })
          send({ type: 'exit', code: result.exitCode })
        } catch (e) {
          if (e instanceof CommandExitError) {
            send({ type: 'exit', code: e.exitCode })
          } else {
            const message = e instanceof Error ? e.message : String(e)
            send({ type: 'error', data: message })
            send({ type: 'exit', code: -1 })
          }
        }
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e)
        send({ type: 'error', data: message })
        send({ type: 'exit', code: -1 })
      } finally {
        closed = true
        try {
          controller.close()
        } catch {
          /* already closed */
        }
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  })
}

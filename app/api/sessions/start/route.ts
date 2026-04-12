import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { provisionProblemSandbox } from '@/lib/e2b/session'
import { SESSION_MS } from '@/lib/constants'
import type { ProblemRow } from '@/lib/types'

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: { problemId?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  if (!body.problemId) {
    return NextResponse.json({ error: 'problemId required' }, { status: 400 })
  }

  const { data: problem, error: pErr } = await supabase
    .from('problems')
    .select('*')
    .eq('id', body.problemId)
    .single()
  if (pErr || !problem) {
    return NextResponse.json({ error: 'Problem not found' }, { status: 404 })
  }

  const { data: existing } = await supabase
    .from('sessions')
    .select('id')
    .eq('user_id', user.id)
    .eq('problem_id', body.problemId)
    .eq('status', 'active')
    .maybeSingle()
  if (existing) {
    return NextResponse.json(
      { error: 'You already have an active session for this problem.' },
      { status: 409 }
    )
  }

  let sandboxId: string
  let sshConnection: string
  try {
    ;({ sandboxId, sshConnection } = await provisionProblemSandbox(problem as ProblemRow))
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Sandbox setup failed'
    return NextResponse.json({ error: message }, { status: 502 })
  }

  const { data: session, error: sErr } = await supabase
    .from('sessions')
    .insert({
      user_id: user.id,
      problem_id: body.problemId,
      e2b_sandbox_id: sandboxId,
      ssh_connection: sshConnection,
      status: 'active',
    })
    .select()
    .single()

  if (sErr || !session) {
    return NextResponse.json({ error: sErr?.message ?? 'Could not save session' }, { status: 500 })
  }

  return NextResponse.json({
    sessionId: session.id,
    sandboxId,
    sshConnection,
    expiresAt: new Date(new Date(session.started_at).getTime() + SESSION_MS).toISOString(),
  })
}

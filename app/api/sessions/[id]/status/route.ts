import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { Sandbox } from 'e2b'
import { SESSION_MS } from '@/lib/constants'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_request: Request, context: Ctx) {
  const { id } = await context.params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data: session, error } = await supabase
    .from('sessions')
    .select('*')
    .eq('id', id)
    .eq('user_id', user.id)
    .single()

  if (error || !session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 })
  }

  const startedAt = new Date(session.started_at).getTime()
  const endsAt = startedAt + SESSION_MS
  let sandboxAlive: boolean | null = null
  if (session.status === 'active' && process.env.E2B_API_KEY) {
    try {
      const info = await Sandbox.getInfo(session.e2b_sandbox_id, {
        apiKey: process.env.E2B_API_KEY,
      })
      sandboxAlive = info.state === 'running'
    } catch {
      sandboxAlive = false
    }
  }

  return NextResponse.json({
    status: session.status,
    startedAt: session.started_at,
    endsAt: new Date(endsAt).toISOString(),
    sandboxAlive,
    sshConnection: session.ssh_connection,
  })
}

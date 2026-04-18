import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export type ResolvedSession = {
  sandboxId: string
  userId: string
  problemId: string
}

export class HttpError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/**
 * Fetch the session row, validate ownership + active status, and return the
 * sandbox reconnection info. Throws `HttpError` with the appropriate status.
 */
export async function resolveSession(sessionId: string): Promise<ResolvedSession> {
  if (typeof sessionId !== 'string' || !sessionId) {
    throw new HttpError('sessionId required', 400)
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    throw new HttpError('Unauthorized', 401)
  }

  const { data: session, error } = await supabase
    .from('sessions')
    .select('id, user_id, problem_id, e2b_sandbox_id, status')
    .eq('id', sessionId)
    .maybeSingle()

  if (error) {
    throw new HttpError(error.message, 500)
  }
  if (!session) {
    throw new HttpError('Session not found', 404)
  }
  if (session.user_id !== user.id) {
    throw new HttpError('Forbidden', 403)
  }
  if (session.status !== 'active') {
    throw new HttpError('Session is not active', 409)
  }

  return {
    sandboxId: session.e2b_sandbox_id,
    userId: session.user_id,
    problemId: session.problem_id,
  }
}

/** Map a thrown error into a JSON error response. */
export function httpErrorResponse(e: unknown): NextResponse {
  if (e instanceof HttpError) {
    return NextResponse.json({ error: e.message }, { status: e.status })
  }
  const message = e instanceof Error ? e.message : 'Internal error'
  const lower = message.toLowerCase()
  if (lower === 'unauthorized') {
    return NextResponse.json({ error: message }, { status: 401 })
  }
  if (lower.includes('not found')) {
    return NextResponse.json({ error: message }, { status: 404 })
  }
  const status = (e as { status?: number })?.status
  if (typeof status === 'number') {
    return NextResponse.json({ error: message }, { status })
  }
  return NextResponse.json({ error: message }, { status: 500 })
}

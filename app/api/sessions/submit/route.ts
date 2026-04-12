import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { gradeInSandbox, killSandbox } from '@/lib/e2b/session'
import { parsePytestSummary } from '@/lib/grader/pytest'
export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: { sessionId?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  if (!body.sessionId) {
    return NextResponse.json({ error: 'sessionId required' }, { status: 400 })
  }

  const { data: session, error: sErr } = await supabase
    .from('sessions')
    .select('*')
    .eq('id', body.sessionId)
    .eq('user_id', user.id)
    .single()

  if (sErr || !session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 })
  }
  if (session.status !== 'active') {
    return NextResponse.json({ error: 'Session is not active' }, { status: 409 })
  }

  const { data: problem, error: pErr } = await supabase
    .from('problems')
    .select('*')
    .eq('id', session.problem_id)
    .single()
  if (pErr || !problem) {
    return NextResponse.json({ error: 'Problem not found' }, { status: 404 })
  }
  const started = new Date(session.started_at).getTime()
  const timeTakenSecs = Math.max(0, Math.floor((Date.now() - started) / 1000))

  let grade
  try {
    grade = await gradeInSandbox(session.e2b_sandbox_id, problem)
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Grader failed'
    return NextResponse.json({ error: message }, { status: 502 })
  } finally {
    await killSandbox(session.e2b_sandbox_id).catch(() => {})
  }

  const parsed = parsePytestSummary(grade.stdout, grade.stderr, grade.exitCode)
  const graderOutput = [
    `exit=${grade.exitCode}`,
    '--- stdout ---',
    grade.stdout,
    '--- stderr ---',
    grade.stderr,
  ].join('\n')

  const { data: submission, error: subErr } = await supabase
    .from('submissions')
    .insert({
      session_id: session.id,
      user_id: user.id,
      problem_id: session.problem_id,
      passed: parsed.passed,
      tests_passed: parsed.testsPassed,
      tests_total: parsed.testsTotal,
      grader_output: graderOutput,
      time_taken_secs: timeTakenSecs,
    })
    .select()
    .single()

  if (subErr || !submission) {
    return NextResponse.json({ error: subErr?.message ?? 'Could not save submission' }, { status: 500 })
  }

  await supabase
    .from('sessions')
    .update({ status: 'submitted', submitted_at: new Date().toISOString() })
    .eq('id', session.id)

  return NextResponse.json({
    submissionId: submission.id,
    passed: submission.passed,
    testsPassed: submission.tests_passed,
    testsTotal: submission.tests_total,
    timeTakenSecs: submission.time_taken_secs,
  })
}
